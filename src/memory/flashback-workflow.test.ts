import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";
import { composeTraits } from "../character/personality.ts";

const directory = mkdtempSync(join(tmpdir(), "simchat-flashbacks-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { openDatabase } = await import("../db/connection.ts");
const { saveCharacter, startStory, getCharacter } =
  await import("../db/character-repository.ts");
const { loadConversationContext, savePersonaMessage } =
  await import("../db/chat-repository.ts");
const {
  createFlashback,
  updateFlashback,
  getFlashbacks,
  transferFlashbackMemory,
  transferFlashbackMemories,
} = await import("../db/flashback-repository.ts");
const { getStory, saveStory } = await import("../db/story-repository.ts");
const { updateAutonomy } = await import("../db/autonomy-repository.ts");
const { saveMemoryProposals, loadMemoryExtractionContext, reviewMemory } =
  await import("./memory-repository.ts");
const { loadRelevantMemories } = await import("./memory-retrieval.ts");
const { embeddingStatus, indexMemories, semanticIds } =
  await import("./embeddings.ts");
const { buildModelMessages } = await import("../chat/prompt-builder.ts");
const { buildPermanentPrompt } = await import("../chat/prompt-builder.ts");
const { listConversations } = await import("../db/web-repository.ts");
const { createAppServer } = await import("../server.ts");
const { analyzeConflicts, getConflicts, reviewConflict } =
  await import("./conflicts.ts");
const db = openDatabase();
after(() => {
  db.close();
  rmSync(directory, { recursive: true, force: true });
});
const character = saveCharacter({ name: "Heeju" });
const parent = startStory(character.id, {
  title: "Présent",
  personaName: "Rina",
  scene: "Bureau FUTURE_SCENE",
  storyTime: "2026-03-01T10:00",
}).conversationId;
const context = loadConversationContext(parent);
db.prepare("UPDATE personas SET description='FUTURE_PERSONA' WHERE id=?").run(
  context.persona.id,
);
db.prepare(
  "UPDATE character_core_versions SET biography_json=? WHERE character_id=?",
).run(JSON.stringify({ fact: "FUTURE_BIO" }), character.id);
savePersonaMessage(parent, context.persona.id, "FUTURE_MESSAGE");
const form = {
  title: "Études",
  startsAt: "2026-02-28T10:00",
  scene: "Bibliothèque",
  characterProfile: "Étudiant",
  personality: "Timide",
  personaProfile: "Étudiante",
};
const ids = (id: number, query: string) =>
  loadRelevantMemories(loadConversationContext(id), query).map((m) => m.id);
test("personnalité temporelle : périodes isolées, bascule au saut temporel, instantané du flashback conservé", () => {
  const fundamentalPersonality = composeTraits(["observant"], "");
  const early = composeTraits(["impulsive"], "TÉMOIN_PASSÉ");
  const later = composeTraits(["calm"], "TÉMOIN_MATURITÉ");
  const future = composeTraits(["attentive"], "TÉMOIN_FUTUR");
  const form = {
    name: "Personnalité datée",
    fundamentalPersonality,
    personality: "TÉMOIN_SANS_DATE",
    personalityPeriods: [
      { startsAt: "2025-01-01T10:00", label: "Études", personality: early },
      {
        startsAt: "2025-01-02T10:00",
        label: "Progression",
        personality: later,
      },
      { startsAt: "2026-03-01T10:00", label: "Présent", personality: future },
    ],
  };
  const c = saveCharacter(form);
  assert.deepEqual(
    getCharacter(c.id).form.personalityPeriods,
    form.personalityPeriods,
  );
  const main = startStory(c.id, {
    title: "Présent",
    personaName: "Rina",
    storyTime: "2026-03-01T10:00",
  }).conversationId;
  const past = createFlashback(main, {
    title: "Études",
    startsAt: "2025-01-01T10:00",
    scene: "Campus",
    usePersonalityTimeline: true,
  }).conversationId;
  const before = loadConversationContext(past);
  const prompt = (id: number) =>
    buildModelMessages(loadConversationContext(id), "Salut")[0].content;
  assert.match(prompt(past), /TÉMOIN_PASSÉ/);
  assert.match(prompt(past), /Remarque les détails visibles/);
  assert.doesNotMatch(
    prompt(past),
    /TÉMOIN_MATURITÉ|TÉMOIN_FUTUR|TÉMOIN_SANS_DATE/,
  );
  assert.match(prompt(main), /TÉMOIN_FUTUR/);
  assert.doesNotMatch(prompt(main), /TÉMOIN_MATURITÉ|TÉMOIN_PASSÉ/);
  const beforeFirst = createFlashback(main, {
    title: "Avant",
    startsAt: "2024-01-01T10:00",
    scene: "Campus",
    usePersonalityTimeline: true,
  }).conversationId;
  assert.match(prompt(beforeFirst), /Remarque les détails visibles/);
  assert.doesNotMatch(prompt(beforeFirst), /TÉMOIN_/);
  const manual = createFlashback(main, {
    title: "Manuel",
    startsAt: "2025-01-01T10:00",
    scene: "Campus",
    personality: "Profil propre au souvenir",
  }).conversationId;
  assert.match(prompt(manual), /Profil propre au souvenir/);
  assert.doesNotMatch(prompt(manual), /Remarque les détails visibles|TÉMOIN_/);
  savePersonaMessage(past, before.persona.id, "Nous sommes au campus.");
  updateAutonomy(past, {
    action: "timeskip",
    expectedTime: "2025-01-01T10:00",
    minutes: 1440,
    note: "",
    acknowledgedIds: [],
  });
  const after = loadConversationContext(past);
  assert.equal(buildPermanentPrompt(before), buildPermanentPrompt(after));
  assert.match(prompt(past), /TÉMOIN_MATURITÉ/);
  assert.doesNotMatch(prompt(past), /TÉMOIN_PASSÉ|TÉMOIN_FUTUR/);
  saveCharacter(
    {
      ...form,
      fundamentalPersonality: "SOCLE_MODIFIÉ",
      personalityPeriods: [],
    },
    c.id,
  );
  assert.match(prompt(past), /TÉMOIN_MATURITÉ/);
  assert.doesNotMatch(prompt(past), /SOCLE_MODIFIÉ/);
  assert.deepEqual(
    getCharacter(c.id, 1).form.personalityPeriods,
    form.personalityPeriods,
  );
  assert.throws(
    () =>
      saveCharacter({
        ...form,
        fundamentalPersonality: composeTraits(["calm"], ""),
      }),
    /Posé.*Impulsif/,
  );
  assert.throws(
    () =>
      saveCharacter({
        ...form,
        personalityPeriods: [
          form.personalityPeriods[0],
          form.personalityPeriods[0],
        ],
      }),
    /date donnée/,
  );
  assert.throws(
    () =>
      saveCharacter({
        ...form,
        personalityPeriods: [
          { ...form.personalityPeriods[0], startsAt: "2025-02-30T10:00" },
        ],
      }),
    /Date fictive/,
  );
  const legacy = startStory(character.id, {
    title: "Ancienne fiche",
    personaName: "Rina",
    storyTime: "2026-03-01T10:00",
  }).conversationId;
  assert.throws(
    () =>
      createFlashback(legacy, {
        title: "Erreur",
        startsAt: "2025-01-01T10:00",
        scene: "Campus",
        usePersonalityTimeline: true,
      }),
    /Enregistre d’abord/,
  );
});
test("flashbacks : passé isolé, date protégée, souvenirs transférés seulement après validation", async () => {
  assert.throws(
    () => createFlashback(parent, { ...form, startsAt: "2026-03-01T10:00" }),
    /précéder/,
  );
  const undated = startStory(character.id, {
    title: "Sans date",
    personaName: "Rina",
    scene: "Café",
  }).conversationId;
  assert.throws(() => createFlashback(undated, form), /précéder/);
  const relationship = "Ils se connaissent de vue, sans avoir échangé. "
    .repeat(12)
    .trim();
  assert.ok(relationship.length > 200);
  assert.throws(
    () => createFlashback(parent, { ...form, relationship: "a".repeat(2001) }),
    /Champ relationship invalide/,
  );
  const { conversationId: past } = createFlashback(parent, {
    ...form,
    relationship,
  });
  const { conversationId: sibling } = createFlashback(parent, {
    ...form,
    title: "Autre souvenir",
    startsAt: "2026-02-27T10:00",
  });
  assert.throws(() => createFlashback(past, form), /principale/);
  assert.equal(getFlashbacks(past).parentConversationId, parent);
  assert.deepEqual(
    getFlashbacks(parent).chapters.map((c) => c.conversationId),
    [sibling, past],
  );
  assert.equal(
    (
      listConversations() as unknown as {
        id: number;
        parentConversationId: number | null;
      }[]
    ).find((c) => c.id === past)?.parentConversationId,
    parent,
  );
  const pastCtx = loadConversationContext(past);
  assert.equal(pastCtx.relationship.label, relationship);
  assert.equal(pastCtx.autonomy.storyTime, form.startsAt);
  assert.equal(pastCtx.recentMessages.length, 0);
  const prompt = JSON.stringify(buildModelMessages(pastCtx, "Salut"));
  assert.ok(prompt.includes(relationship));
  assert.ok(
    prompt.includes("Étudiant") &&
      prompt.includes("Timide") &&
      prompt.includes("Bibliothèque"),
  );
  assert.ok(!prompt.includes("FUTURE_"));
  const global = Number(
    db
      .prepare(
        "INSERT INTO memory_items(character_id,memory_type,scope,title,content,review_status) VALUES(?,'fact','global_character','FUTURE_GLOBAL','FUTURE_GLOBAL','approved')",
      )
      .run(character.id).lastInsertRowid,
  );
  assert.ok(ids(parent, "FUTURE_GLOBAL").includes(global));
  assert.deepEqual(ids(past, "FUTURE_GLOBAL"), []);
  assert.equal(embeddingStatus(pastCtx).total, 0);
  const source = savePersonaMessage(
    past,
    pastCtx.persona.id,
    "Mon livre préféré est Dune.",
  );
  assert.equal(
    db.prepare("SELECT narrative_time FROM messages WHERE id=?").get(source.id)
      ?.narrative_time,
    form.startsAt,
  );
  const saved = saveMemoryProposals(loadMemoryExtractionContext(past), {
    memories: [
      {
        memoryType: "preference",
        scope: "relationship",
        title: "Dune",
        content: "Rina préfère Dune.",
        keywords: ["Dune"],
        eventDatetime: null,
        importance: 4,
        emotionalWeight: 0,
        confidence: 1,
        sourceMessageIds: [source.id],
      },
    ],
  }).created[0];
  assert.throws(() => transferFlashbackMemory(past, saved.id), /validé/);
  reviewMemory(saved.id, { decision: "accept" });
  assert.ok(ids(past, "Dune").includes(saved.id));
  assert.ok(!ids(sibling, "Dune").includes(saved.id));
  assert.ok(!ids(parent, "Dune").includes(saved.id));
  await indexMemories(pastCtx, async (texts) => texts.map(() => [1, 0]));
  assert.deepEqual(await semanticIds(pastCtx, "livre", async () => [[1, 0]]), [
    saved.id,
  ]);
  assert.deepEqual(
    await semanticIds(loadConversationContext(sibling), "livre", async () => [
      [1, 0],
    ]),
    [],
  );
  const target = transferFlashbackMemory(past, saved.id);
  assert.equal(
    transferFlashbackMemory(past, saved.id).memoryId,
    target.memoryId,
  );
  assert.ok(!ids(parent, "Dune").includes(target.memoryId));
  reviewMemory(target.memoryId, { decision: "accept" });
  assert.ok(ids(parent, "Dune").includes(target.memoryId));
  assert.ok(!ids(past, "Dune").includes(target.memoryId));
  assert.equal(
    db
      .prepare("SELECT message_id FROM memory_sources WHERE memory_id=?")
      .get(target.memoryId)?.message_id,
    source.id,
  );
  assert.throws(
    () =>
      updateAutonomy(past, {
        action: "timeskip",
        expectedTime: form.startsAt,
        minutes: 1440,
        note: "",
        acknowledgedIds: [],
      }),
    /début de l’histoire principale/,
  );
  assert.equal(
    loadConversationContext(parent).autonomy.storyTime,
    "2026-03-01T10:00",
  );
  db.prepare(
    "UPDATE memory_items SET lifecycle_status='invalidated' WHERE id=?",
  ).run(saved.id);
  assert.ok(!ids(parent, "Dune").includes(target.memoryId));
});
test("routes flashbacks : création et retour parent, validations HTTP", async () => {
  const server = createAppServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/conversations/`;
    const post = (id: number, body: unknown, suffix = "") =>
      fetch(root + id + "/flashbacks" + suffix, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    assert.equal((await post(parent, { ...form, startsAt: "" })).status, 400);
    const response = await post(parent, { ...form, title: "Flashback HTTP" });
    assert.equal(response.status, 201);
    const { conversationId } = await response.json();
    const data = await (
      await fetch(root + conversationId + "/flashbacks")
    ).json();
    assert.equal(data.parentConversationId, parent);
    assert.equal(data.canEdit, true);
    const edit = {
      ...data.configuration.form,
      title: "Flashback corrigé",
      expectedVersion: data.configuration.version,
    };
    assert.equal((await post(conversationId, edit, "/edit")).status, 200);
    assert.equal((await post(conversationId, edit, "/edit")).status, 409);
    assert.equal((await post(parent, edit, "/edit")).status, 409);
    assert.equal(
      (await post(conversationId, { memoryId: 999999 }, "/transfer")).status,
      409,
    );
    assert.equal(
      (await post(conversationId, { memoryIds: [] }, "/transfer")).status,
      400,
    );
    assert.equal(
      (await post(conversationId, { memoryIds: [999999] }, "/transfer")).status,
      409,
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test("modification du flashback : point de départ versionné, horloge protégée, messages et souvenirs intacts", () => {
  const past = createFlashback(parent, {
    ...form,
    title: "À modifier",
    location: "Campus",
  }).conversationId;
  const data = getFlashbacks(past);
  assert.equal(data.dateLocked, false);
  const edit = {
    ...data.configuration!.form,
    title: "Première rencontre",
    startsAt: "2025-01-01T10:00",
    relationship: "Ils se connaissent de vue. ".repeat(20),
    location: "Cour",
    scene: "Concert étudiant",
    characterProfile: "Guitariste",
    personality: "Curieux",
    personaProfile: "Cheveux cuivrés",
    usePersonalityTimeline: false,
    expectedVersion: data.configuration!.version,
  };
  updateFlashback(past, edit);
  const updated = loadConversationContext(past);
  const prompt = JSON.stringify(buildModelMessages(updated, "Salut"));
  assert.equal(updated.autonomy.storyTime, edit.startsAt);
  assert.equal(updated.scene?.location, "Cour");
  assert.equal(updated.relationship.label, edit.relationship.trim());
  assert.match(prompt, /Guitariste/);
  assert.match(prompt, /Cheveux cuivrés/);
  assert.doesNotMatch(prompt, /FUTURE_/);
  assert.equal(getStory(past).initialVersions.length, 2);
  assert.equal(getStory(past).initialVersions[1].form.title, "À modifier");
  const message = savePersonaMessage(
    past,
    updated.persona.id,
    "Je joue de la basse.",
  );
  const [memory] = saveMemoryProposals(loadMemoryExtractionContext(past), {
    memories: [
      {
        memoryType: "fact",
        scope: "relationship",
        title: "Basse",
        content: "Rina joue de la basse.",
        keywords: ["basse"],
        eventDatetime: null,
        importance: 4,
        emotionalWeight: 0,
        confidence: 1,
        sourceMessageIds: [message.id],
      },
    ],
  }).created;
  reviewMemory(memory.id, { decision: "accept" });
  const before = getStory(past);
  saveStory(past, {
    section: "current",
    expectedVersion: before.current!.version,
    location: "Salle de musique",
    scene: "Ils répètent",
    atmosphere: "Calme",
    summary: "Répétition",
  });
  const current = getStory(past).current;
  const next = {
    ...edit,
    expectedVersion: getFlashbacks(past).configuration!.version,
    scene: "Départ corrigé",
    title: "Titre corrigé",
  };
  assert.equal(getFlashbacks(past).dateLocked, true);
  assert.throws(
    () => updateFlashback(past, { ...next, startsAt: "2024-01-01T10:00" }),
    /protégée/,
  );
  updateFlashback(past, next);
  assert.deepEqual(getStory(past).current, current);
  assert.equal(getStory(past).initial!.form.scene, "Départ corrigé");
  assert.equal(
    loadConversationContext(past).recentMessages[0].content,
    "Je joue de la basse.",
  );
  assert.equal(
    db.prepare("SELECT narrative_time FROM messages WHERE id=?").get(message.id)
      ?.narrative_time,
    edit.startsAt,
  );
  assert.ok(ids(past, "Basse").includes(memory.id));
  assert.equal(
    loadConversationContext(parent).autonomy.storyTime,
    "2026-03-01T10:00",
  );
});

test("continuité chronologique : rappel lexical et sémantique sans fuite, copie ni appel supplémentaire", async () => {
  const root = startStory(character.id, {
    title: "Chronologie partagée",
    personaName: "Rina",
    scene: "Bureau",
    storyTime: "2026-03-01T10:00",
  }).conversationId;
  const chapter = (startsAt: string, title: string, parentId = root) =>
    createFlashback(parentId, { ...form, startsAt, title }).conversationId;
  const first = chapter("2020-01-01T10:00", "Première rencontre"),
    next = chapter("2020-01-01T12:00", "Déjeuner"),
    simultaneous = chapter("2020-01-01T12:00", "Même heure"),
    future = chapter("2020-01-02T10:00", "Le lendemain");
  const otherRoot = startStory(character.id, {
    title: "Univers parallèle",
    personaId: loadConversationContext(root).persona.id,
    scene: "Bureau",
    storyTime: "2026-03-01T10:00",
  }).conversationId;
  const foreign = chapter("2019-01-01T10:00", "Autre histoire", otherRoot);
  const source = (id: number, content: string) =>
    savePersonaMessage(id, loadConversationContext(id).persona.id, content).id;
  const proposal = (
    id: number,
    title: string,
    sourceIds: number[],
    approved = true,
  ) => {
    const m = saveMemoryProposals(loadMemoryExtractionContext(id), {
      memories: [
        {
          memoryType: "preference",
          scope: "relationship",
          title,
          content: title,
          keywords: ["chronologie"],
          eventDatetime: null,
          importance: 4,
          emotionalWeight: 0,
          confidence: 1,
          sourceMessageIds: sourceIds,
        },
      ],
    }).created[0];
    if (approved) reviewMemory(m.id, { decision: "accept" });
    return m.id;
  };
  const firstSource = source(first, "Rina aime les romans policiers.");
  const early = proposal(first, "Romans policiers", [firstSource]);
  const pending = proposal(
    first,
    "Information non validée",
    [source(first, "Information non validée")],
    false,
  );
  const equalDate = proposal(simultaneous, "Scène simultanée", [
    source(simultaneous, "Scène simultanée"),
  ]);
  const later = proposal(future, "Événement futur", [
    source(future, "Événement futur"),
  ]);
  const unrelated = proposal(foreign, "Univers étranger", [
    source(foreign, "Univers étranger"),
  ]);
  const atSameTime = loadConversationContext(next);
  assert.deepEqual(ids(next, "chronologie"), [early]);
  assert.deepEqual(
    getFlashbacks(next).inherited.map((m) => m.id),
    [early],
  );
  assert.deepEqual(ids(root, "Romans policiers"), []);
  assert.ok(!ids(first, "chronologie").includes(equalDate));
  assert.ok(
    !ids(next, "chronologie").some((id) =>
      [pending, equalDate, later, unrelated].includes(id),
    ),
  );
  assert.equal(embeddingStatus(atSameTime).total, 1);
  await indexMemories(loadConversationContext(first), async (texts) =>
    texts.map(() => [1, 0]),
  );
  assert.deepEqual(
    await semanticIds(atSameTime, "livres", async () => [[1, 0]]),
    [early],
  );
  assert.equal(embeddingStatus(atSameTime).indexed, 1);
  const prompt = JSON.stringify(
    buildModelMessages(
      atSameTime,
      "Tu te rappelles ?",
      loadRelevantMemories(atSameTime, "romans"),
    ),
  );
  assert.ok(
    prompt.includes("Romans policiers") && prompt.includes("2020-01-01T10:00"),
  );
  assert.ok(!prompt.includes("Événement futur"));
  // Two overlapping scenes: the date of the last source is authoritative.
  updateAutonomy(first, {
    action: "timeskip",
    expectedTime: "2020-01-01T10:00",
    minutes: 120,
    note: "",
    acknowledgedIds: [],
  });
  const equalitySource = source(first, "Connu à midi");
  const simultaneousSource = proposal(first, "Connu à midi", [
    firstSource,
    equalitySource,
  ]);
  assert.ok(!ids(next, "Connu à midi").includes(simultaneousSource));
  updateAutonomy(first, {
    action: "timeskip",
    expectedTime: "2020-01-01T12:00",
    minutes: 60,
    note: "",
    acknowledgedIds: [],
  });
  const mixed = proposal(first, "Fait appris à treize heures", [
    firstSource,
    source(first, "Fait appris à treize heures"),
  ]);
  assert.ok(!ids(next, "Fait appris à treize heures").includes(mixed));
  source(next, "Déjeuner");
  updateAutonomy(next, {
    action: "timeskip",
    expectedTime: "2020-01-01T12:00",
    minutes: 120,
    note: "",
    acknowledgedIds: [],
  });
  assert.ok(ids(next, "Fait appris à treize heures").includes(mixed));
  assert.ok(!ids(next, "Scène simultanée").includes(equalDate));
  assert.ok(!ids(next, "Événement futur").includes(later));
  const unknown = source(first, "Date inconnue");
  db.prepare("UPDATE messages SET narrative_time=NULL WHERE id=?").run(unknown);
  const undated = proposal(first, "Date inconnue", [unknown]);
  assert.ok(!ids(next, "Date inconnue").includes(undated));
  // A correction invalidates the historical memory everywhere, including indexed recall.
  db.prepare(
    "INSERT INTO messages(conversation_id,sequence_number,sender_type,persona_id,content,supersedes_message_id) VALUES(?,999,'persona',?,'Correction',?)",
  ).run(first, loadConversationContext(first).persona.id, firstSource);
  assert.ok(!ids(next, "Romans policiers").includes(early));
  assert.ok(!getFlashbacks(next).inherited.some((m) => m.id === early));
  assert.ok(
    !(
      await semanticIds(loadConversationContext(next), "livres", async () => [
        [1, 0],
      ])
    ).includes(early),
  );
});

test("bilan de flashback : transfert atomique, idempotent et validation individuelle", () => {
  const { conversationId: past } = createFlashback(parent, {
    ...form,
    title: "Bilan groupé",
    startsAt: "2021-01-01T10:00",
  });
  const ctx = loadConversationContext(past);
  const message = savePersonaMessage(
    past,
    ctx.persona.id,
    "Je joue de la basse et j'aime le thé.",
  );
  const items = saveMemoryProposals(loadMemoryExtractionContext(past), {
    memories: ["Basse", "Thé", "À vérifier"].map((title) => ({
      memoryType: "preference",
      scope: "relationship",
      title,
      content: title,
      keywords: [title],
      eventDatetime: null,
      importance: 4,
      emotionalWeight: 0,
      confidence: 1,
      sourceMessageIds: [message.id],
    })),
  }).created;
  for (const item of items.slice(0, 2))
    reviewMemory(item.id, { decision: "accept" });
  assert.throws(
    () => transferFlashbackMemories(past, [items[0].id, items[2].id]),
    /validé/,
  );
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM flashback_memory_transfers WHERE source_memory_id=?",
      )
      .get(items[0].id)?.n,
    0,
  );
  assert.throws(
    () => transferFlashbackMemories(past, [items[0].id, items[0].id]),
    /distincts/,
  );
  const result = transferFlashbackMemories(
    past,
    items.slice(0, 2).map((m) => m.id),
  );
  assert.equal(result.createdCount, 2);
  assert.equal(result.duplicateCount, 0);
  const again = transferFlashbackMemories(
    past,
    items.slice(0, 2).map((m) => m.id),
  );
  assert.equal(again.createdCount, 0);
  assert.equal(again.duplicateCount, 2);
  assert.deepEqual(
    again.memories.map((m) => m.memoryId),
    result.memories.map((m) => m.memoryId),
  );
  for (const item of result.memories) {
    assert.equal(
      db
        .prepare("SELECT review_status FROM memory_items WHERE id=?")
        .get(item.memoryId)?.review_status,
      "proposed",
    );
    assert.equal(
      db
        .prepare("SELECT message_id FROM memory_sources WHERE memory_id=?")
        .get(item.memoryId)?.message_id,
      message.id,
    );
  }
  assert.ok(!ids(parent, "Basse").includes(result.memories[0].memoryId));
  reviewMemory(result.memories[0].memoryId, { decision: "accept" });
  assert.ok(ids(parent, "Basse").includes(result.memories[0].memoryId));
});

test("contradictions entre époques : sources datées, aucun futur, historique protégé", async () => {
  const root = startStory(character.id, {
    title: "Contradictions temporelles",
    personaName: "Rina",
    scene: "Bureau",
    storyTime: "2026-03-01T10:00",
  }).conversationId;
  const create = (startsAt: string, title: string) =>
    createFlashback(root, { ...form, startsAt, title }).conversationId;
  const first = create("2017-01-01T10:00", "Études"),
    later = create("2018-01-01T10:00", "Diplôme"),
    future = create("2019-01-01T10:00", "Futur");
  function add(id: number, content: string) {
    const ctx = loadConversationContext(id);
    const message = savePersonaMessage(id, ctx.persona.id, content);
    const m = saveMemoryProposals(loadMemoryExtractionContext(id), {
      memories: [
        {
          memoryType: "fact",
          scope: "relationship",
          title: "Ville natale",
          content,
          keywords: ["ville"],
          eventDatetime: null,
          importance: 4,
          emotionalWeight: 0,
          confidence: 1,
          sourceMessageIds: [message.id],
        },
      ],
    }).created[0];
    reviewMemory(m.id, { decision: "accept" });
    return m.id;
  }
  const old = add(first, "Je suis née à Paris."),
    now = add(later, "Je suis née à Lyon."),
    afterId = add(future, "FUTUR_INTERDIT");
  assert.equal(getConflicts(first).hasMore, false);
  const result = await analyzeConflicts(
    later,
    0,
    undefined,
    undefined,
    async ({ messages }) => {
      const pairs = JSON.parse(messages[1].content);
      assert.equal(pairs.length, 1);
      assert.deepEqual([pairs[0].left.id, pairs[0].right.id], [old, now]);
      assert.equal(pairs[0].left.acquiredStoryTime, "2017-01-01T10:00");
      assert.equal(pairs[0].right.acquiredStoryTime, "2018-01-01T10:00");
      assert.ok(!JSON.stringify(pairs).includes("FUTUR_INTERDIT"));
      assert.equal(pairs[0].left.sources.length, 1);
      return {
        model: "mock",
        done: true,
        metrics: {},
        totalDurationMs: 1,
        content: JSON.stringify({
          findings: [
            {
              pair: 1,
              classification: "contradiction",
              category: "fact",
              severity: 4,
              explanation: "Villes différentes",
              suggestion: "Vérifier la ville natale",
            },
          ],
        }),
      } as Awaited<
        ReturnType<typeof import("../ollama/client.ts").generateStructuredReply>
      >;
    },
  );
  const report = result.reports[0];
  assert.equal(report.left.historical, true);
  assert.equal(report.left.chapterTitle, "Études");
  assert.equal(result.hasMore, false);
  assert.throws(
    () => reviewConflict(later, 0, report.id, "keep_right"),
    /scène antérieure/,
  );
  reviewConflict(later, 0, report.id, "keep_left");
  assert.equal(
    db.prepare("SELECT review_status FROM memory_items WHERE id=?").get(old)
      ?.review_status,
    "approved",
  );
  assert.equal(
    db.prepare("SELECT review_status FROM memory_items WHERE id=?").get(now)
      ?.review_status,
    "superseded",
  );
  assert.equal(
    db.prepare("SELECT review_status FROM memory_items WHERE id=?").get(afterId)
      ?.review_status,
    "approved",
  );
});
