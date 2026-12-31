import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { SQLInputValue } from "node:sqlite";
import type { AddressInfo } from "node:net";

const directory = mkdtempSync(join(tmpdir(), "memory-retrieval-"));
const previousPath = process.env.CHARACTER_CHAT_DB;
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
for (const script of ["init", "seed-demo", "seed-demo"]) {
  execFileSync(process.execPath, [`src/db/${script}.ts`], { env: process.env });
}
const { openDatabase } = await import("../db/connection.ts");
const { loadConversationContext } = await import("../db/chat-repository.ts");
const { updateAutonomy } = await import("../db/autonomy-repository.ts");
const { savePersonaMessage } = await import("../db/chat-repository.ts");
const {
  loadRelevantMemories,
  formatMemorySection,
  buildMemoryFtsQuery,
  loadHybridMemories,
} = await import("./memory-retrieval.ts");
const { buildModelMessages } = await import("../chat/prompt-builder.ts");
const { reviewMemory } = await import("./memory-repository.ts");
const { indexMemories, embeddingStatus, semanticIds } =
  await import("./embeddings.ts");
const { createAppServer } = await import("../server.ts");
const db = openDatabase();
const context = loadConversationContext(1);
function add(overrides: Record<string, SQLInputValue> = {}) {
  const fields = {
    story_id: context.story.id,
    character_id: context.character.id,
    persona_id: context.persona.id,
    relationship_id: context.relationship.id,
    scope: "relationship",
    memory_type: "preference",
    title: "Lieux calmes",
    content: "Le persona préfère les endroits paisibles.",
    keywords: "tranquillité",
    importance: 3,
    emotional_weight: 0,
    review_status: "approved",
    lifecycle_status: "active",
    ...overrides,
  };
  return Number(
    db
      .prepare(
        `INSERT INTO memory_items(${Object.keys(fields).join(",")})
    VALUES (${Object.keys(fields)
      .map(() => "?")
      .join(",")})`,
      )
      .run(...Object.values(fields)).lastInsertRowid,
  );
}
const ids = (message = "zebrafantastique", options = {}) =>
  loadRelevantMemories(context, message, options).map((m) => m.id);
beforeEach(() => {
  db.exec("DELETE FROM memory_reviews; DELETE FROM memory_items;");
});
after(() => {
  db.close();
  if (previousPath === undefined) delete process.env.CHARACTER_CHAT_DB;
  else process.env.CHARACTER_CHAT_DB = previousPath;
  rmSync(directory, { recursive: true, force: true });
});

test("temps narratif : acquisition distincte de l’événement, sources multiples et filtrage lexical/semantic avant classement", async () => {
  // Use a dedicated story so existing undated fixtures stay unchanged.
  const { saveCharacter, startStory } =
    await import("../db/character-repository.ts");
  const character = saveCharacter({ name: "Temporalité" });
  const { conversationId } = startStory(character.id, {
    title: "Chronologie",
    personaName: "Sam",
    scene: "Ils parlent.",
  });
  const undated = loadConversationContext(conversationId);
  const old = savePersonaMessage(
    conversationId,
    undated.persona.id,
    "Échange avant la définition de l’horloge",
  );
  updateAutonomy(conversationId, {
    action: "settings",
    level: "balanced",
    storyTime: "2017-09-12T21:30",
  });
  const past = loadConversationContext(conversationId);
  const earlier = savePersonaMessage(
    conversationId,
    past.persona.id,
    "On se retrouvera au théâtre le 15 septembre.",
  );
  updateAutonomy(conversationId, {
    action: "timeskip",
    expectedTime: past.autonomy.storyTime,
    minutes: 4320,
    note: "",
    acknowledgedIds: [],
  });
  const present = loadConversationContext(conversationId);
  const later = savePersonaMessage(
    conversationId,
    past.persona.id,
    "Je n'avais jamais dit que je jouais du violon.",
  );
  assert.equal(
    db.prepare("SELECT narrative_time FROM messages WHERE id=?").get(old.id)
      ?.narrative_time,
    null,
  );
  assert.equal(
    db.prepare("SELECT narrative_time FROM messages WHERE id=?").get(earlier.id)
      ?.narrative_time,
    "2017-09-12T21:30",
  );
  assert.equal(
    db.prepare("SELECT narrative_time FROM messages WHERE id=?").get(later.id)
      ?.narrative_time,
    "2017-09-15T21:30",
  );
  assert.throws(
    () =>
      updateAutonomy(conversationId, {
        action: "settings",
        level: "balanced",
        storyTime: "2017-09-12T21:30",
      }),
    /flashback/,
  );
  const attach = (
    title: string,
    sources: number[],
    event_datetime: string | null,
  ) => {
    const id = add({
      story_id: past.story.id,
      character_id: past.character.id,
      persona_id: past.persona.id,
      relationship_id: past.relationship.id,
      source_conversation_id: conversationId,
      title,
      content: title,
      keywords: "théâtre violon",
      event_datetime,
      importance: 5,
    });
    for (const source of sources)
      db.prepare(
        "INSERT INTO memory_sources(memory_id,message_id) VALUES(?,?)",
      ).run(id, source);
    return id;
  };
  const planned = attach("Théâtre", [earlier.id], "2017-09-15T21:30");
  const secret = attach("Violon révélé", [earlier.id, later.id], "2017-01-01");
  const generate = async (texts: string[]) => texts.map(() => [1, 0]);
  await indexMemories(present, generate);
  assert.equal(embeddingStatus(past).total, 1);
  assert.deepEqual(await semanticIds(past, "musique", generate), [planned]);
  assert.deepEqual(
    loadRelevantMemories(past, "violon théâtre", {}, [secret, planned]).map(
      (m) => m.id,
    ),
    [planned],
  );
  assert.deepEqual(
    loadRelevantMemories(past, "zebrafantastique").map((m) => m.id),
    [planned],
  );
  assert.deepEqual(
    new Set(loadRelevantMemories(present, "violon théâtre").map((m) => m.id)),
    new Set([planned, secret]),
  );
  const correction = Number(
    db
      .prepare(
        "INSERT INTO messages(conversation_id,sequence_number,sender_type,persona_id,content,supersedes_message_id) VALUES(?,100,'persona',?,'Correction',?)",
      )
      .run(conversationId, past.persona.id, earlier.id).lastInsertRowid,
  );
  assert.equal(
    db.prepare("SELECT narrative_time FROM messages WHERE id=?").get(correction)
      ?.narrative_time,
    "2017-09-12T21:30",
  );
});

test("hybride adaptatif : bonjour sans embeddings, allusion et question avec secours sémantique", async () => {
  const target = add({
    title: "Rendez-vous au théâtre",
    content: "Billets réservés",
    importance: 2,
  });
  let calls = 0;
  const search: typeof semanticIds = async (
    _ctx,
    _message,
    _generate,
    report,
  ) => {
    calls++;
    report?.("semantic");
    return [target];
  };
  const stats: string[] = [];
  await loadHybridMemories(
    context,
    "Bonjour !",
    (s) => stats.push(s.mode),
    search,
  );
  assert.equal(calls, 0);
  assert.deepEqual(
    (
      await loadHybridMemories(
        context,
        "Et samedi ?",
        (s) => stats.push(s.mode),
        search,
      )
    ).map((m) => m.id),
    [target],
  );
  assert.equal(calls, 1);
  assert.deepEqual(stats, ["lexical", "semantic"]);
});

test("accepted et corrected injectés ; l'original corrigé et les données internes restent hors du prompt", () => {
  const accepted = add();
  const corrected = add({
    review_status: "proposed",
    title: "Ancienne proposition",
    content: "Texte original erroné",
  });
  reviewMemory(corrected, {
    decision: "correct",
    title: "Titre corrigé",
    content: "Contenu corrigé fidèle",
    reason: "Motif technique secret",
  });
  const memories = loadRelevantMemories(context, "calmes corrigé");
  assert.deepEqual(
    new Set(memories.map((m) => m.id)),
    new Set([accepted, corrected]),
  );
  const prompt = buildModelMessages(context, "Bonjour", memories)[0].content;
  assert.match(prompt, /SOUVENIRS VALIDÉS PERTINENTS/);
  assert.match(prompt, /Contenu corrigé fidèle/);
  assert.doesNotMatch(
    prompt,
    /Texte original erroné|Motif technique secret|proposal_key|review_status|confidence|sourceExcerpt/,
  );
});

test("embeddings : reformulation sans mots communs, isolation, cache et invalidation", async () => {
  const target = add({
    title: "Préférence",
    content: "Le persona fuit les lieux bruyants.",
    keywords: "vacarme",
    scope: "story",
  });
  const other = add({
    title: "Autre fait",
    content: "Réunion",
    scope: "story",
  });
  add({ story_id: 2 });
  add({ review_status: "proposed" });
  add({ lifecycle_status: "expired" });
  let calls = 0;
  const generate = async (texts: string[]) => {
    calls++;
    return texts.map((text) =>
      text.includes("vacarme") || text.includes("paisible") ? [1, 0] : [0, 1],
    );
  };
  assert.deepEqual(await indexMemories(context, generate), {
    model: "bge-m3:latest",
    total: 2,
    indexed: 2,
  });
  await indexMemories(context, generate);
  assert.equal(calls, 1);
  assert.deepEqual(ids("paisible"), []);
  const semantic = await semanticIds(context, "paisible", generate);
  assert.deepEqual(semantic, [target]);
  assert.deepEqual(
    loadRelevantMemories(context, "paisible", {}, semantic).map((m) => m.id),
    [target],
  );
  assert.deepEqual(
    await semanticIds(loadConversationContext(2), "paisible", generate),
    [],
  );
  db.prepare(
    "UPDATE memory_items SET content='Nouvelle information' WHERE id=?",
  ).run(target);
  assert.equal(embeddingStatus(context).indexed, 1);
  assert.deepEqual(await semanticIds(context, "paisible", generate), []);
  assert.deepEqual(
    await semanticIds(context, "paisible", async () => {
      throw Error("offline");
    }),
    [],
  );
  assert.deepEqual(
    loadRelevantMemories(context, "réunion").map((m) => m.id),
    [other],
  );
});

test("tous les statuts non validés et les cycles inactifs sont exclus de FTS et du fallback", () => {
  const valid = add();
  for (const review_status of ["proposed", "rejected", "superseded"])
    add({ review_status });
  for (const lifecycle_status of ["expired", "resolved", "invalidated"])
    add({ lifecycle_status });
  assert.deepEqual(ids("calmes"), [valid]);
  assert.deepEqual(ids(), [valid]);
});

test("chaque rattachement étranger est exclu pour tous les scopes", () => {
  for (const scope of [
    "global_character",
    "story",
    "relationship",
    "persona",
  ]) {
    const valid = add({ scope });
    for (const key of [
      "story_id",
      "character_id",
      "persona_id",
      "relationship_id",
    ])
      add({ scope, [key]: 2 });
    assert.ok(ids("calmes").includes(valid));
  }
  const selected = loadRelevantMemories(context, "calmes");
  assert.equal(selected.length, 4);
  assert.deepEqual(
    loadRelevantMemories(loadConversationContext(2), "calmes"),
    [],
  );
});

test("le rattachement requis par le scope ne peut pas être nul ; relation absente exclut ses souvenirs", () => {
  for (const [scope, key] of [
    ["global_character", "character_id"],
    ["story", "story_id"],
    ["relationship", "relationship_id"],
    ["persona", "persona_id"],
  ]) {
    add({ scope, [key]: null });
  }
  assert.deepEqual(ids("calmes"), []);
  add();
  assert.deepEqual(
    loadRelevantMemories(
      { ...context, relationship: { ...context.relationship, id: null } },
      "calmes",
    ),
    [],
  );
});

test("souvenirs sans restrictions supplémentaires respectent leur scope principal", () => {
  const global = add({
    scope: "global_character",
    story_id: null,
    persona_id: null,
    relationship_id: null,
  });
  const persona = add({
    scope: "persona",
    story_id: null,
    character_id: null,
    relationship_id: null,
  });
  assert.deepEqual(new Set(ids("calmes")), new Set([global, persona]));
});

test("accents et apostrophes ; recherche dans titre, contenu et mots-clés", () => {
  const title = add({
    scope: "story",
    title: "Été à l’école",
    content: "Information",
    keywords: "",
  });
  const content = add({
    scope: "story",
    title: "Autre",
    content: "Un éléphant",
    keywords: "",
  });
  const keyword = add({
    scope: "story",
    title: "Autre",
    content: "Information",
    keywords: "sérénité",
  });
  assert.deepEqual(ids("l'école"), [title]);
  assert.deepEqual(ids("elephant"), [content]);
  assert.deepEqual(ids("serenite"), [keyword]);
});

test("FTS utilise OR : un seul mot correspondant suffit parmi plusieurs", () => {
  const memory = add({ scope: "story", importance: 1 });
  assert.deepEqual(ids("calmes volcaninconnu astronaute"), [memory]);
  assert.match(buildMemoryFtsQuery("calmes volcan")!, / OR /);
});

test("fallback importance 3 avec reformulation sans aucun mot significatif partagé", () => {
  const memory = add();
  add({ importance: 2 });
  assert.deepEqual(ids("Où souhaiterais-tu passer la soirée ?"), [memory]);
  for (const message of [
    "",
    "   ",
    "je le la et",
    '"*(): NOT OR AND - ^',
    "inconnu",
  ]) {
    assert.deepEqual(ids(message), [memory]);
  }
});

test("fallback plafonné à deux ; fusion sans doublons et classement stable", () => {
  const high = add({ importance: 5 });
  const emotional = add({ importance: 3, emotional_weight: -5 });
  add({ importance: 3, emotional_weight: 1 });
  assert.deepEqual(ids(), [high, emotional]);
  const result = ids("calmes");
  assert.equal(result.length, 3);
  assert.equal(new Set(result).size, 3);
  assert.deepEqual(result, ids("calmes"));
  const match = add({ scope: "story", title: "Rareuniquement", importance: 1 });
  assert.equal(ids("Rareuniquement")[0], match);
});

test("limites de nombre et budget exact incluant la section ; aucune troncature", () => {
  for (let i = 0; i < 12; i++) add({ title: `Calmes ${i}` });
  assert.equal(ids("calmes").length, 8);
  assert.equal(ids("calmes", { maxMemories: 2 }).length, 2);
  const limited = loadRelevantMemories(context, "calmes", {
    maxCharacters: 700,
  });
  assert.ok(limited.length > 0);
  assert.ok(formatMemorySection(limited).length <= 700);
  assert.deepEqual(ids("calmes", { maxCharacters: 5 }), []);
  assert.deepEqual(ids("calmes", { maxMemories: 0 }), []);
  const oversized = add({ content: "x".repeat(4000), importance: 5 });
  assert.ok(!ids("calmes").includes(oversized));
});

test("section absente sans souvenir pertinent et contexte existant conservé", () => {
  add({
    scope: "story",
    title: "Sujet étranger",
    content: "Donnée",
    keywords: "",
  });
  const memories = loadRelevantMemories(context, "zebrafantastique");
  assert.deepEqual(memories, []);
  const prompt = buildModelMessages(context, "Question", memories);
  assert.doesNotMatch(prompt[0].content, /SOUVENIRS VALIDÉS PERTINENTS/);
  for (const heading of [
    "HISTOIRE",
    "PERSONA HUMAIN",
    "PERSONNAGE INCARNÉ",
    "RELATION — CONTEXTE INITIAL",
    "SCÈNE ACTUELLE",
    "CONSIGNES DE STYLE",
  ])
    assert.ok(prompt[0].content.includes(heading));
  assert.equal(prompt.at(-1)?.content, "Question");
});

test("récupération en lecture seule : aucune ligne ni statistique modifiée", () => {
  add();
  const before = db.prepare("SELECT * FROM memory_items").all();
  ids("calmes");
  ids();
  assert.deepEqual(db.prepare("SELECT * FROM memory_items").all(), before);
});

test("endpoint streaming : le prompt transmis contient uniquement le souvenir validé", async () => {
  add({ content: "Souvenir accepté témoin" });
  add({ content: "Proposition secrète exclue", review_status: "proposed" });
  let captured: { role: string; content: string }[] = [];
  const server = createAppServer(undefined, async (messages) => {
    captured = messages;
    return new ReadableStream({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(
            JSON.stringify({
              message: { content: "Réponse simulée" },
              done: true,
            }) + "\n",
          ),
        );
        controller.close();
      },
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const response = await fetch(
      `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/conversations/1/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Bonjour" }),
      },
    );
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "Réponse simulée");
    assert.match(captured[0].content, /Souvenir accepté témoin/);
    assert.match(captured[0].content, /TONALITÉ ADULTE/);
    assert.match(captured[0].content, /émotions ambivalentes/);
    assert.match(captured[0].content, /consentement et l’autonomie/);
    assert.match(
      captured[0].content,
      /ni décider de ses actions, de ses pensées ou de ses émotions/,
    );
    assert.doesNotMatch(captured[0].content, /Proposition secrète exclue/);
    assert.equal(captured.at(-1)?.content, "Bonjour");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("HTTP embeddings : indexation locale, rappel sémantique et pensées privées exclues", async () => {
  add({
    scope: "story",
    title: "Préférence durable",
    content: "Le persona fuit le vacarme.",
    keywords: "bruit",
  });
  add({ review_status: "proposed", content: "secret non validé" });
  const originalFetch = globalThis.fetch;
  const inputs: string[][] = [];
  globalThis.fetch = async (url, init) => {
    if (typeof url === "string" && url.endsWith("/api/embed")) {
      const body = JSON.parse(String(init?.body));
      inputs.push(body.input);
      assert.equal(body.model, "bge-m3:latest");
      return Response.json({ embeddings: body.input.map(() => [1, 0]) });
    }
    return originalFetch(url, init);
  };
  let captured: { role: string; content: string }[] = [];
  const server = createAppServer(undefined, async (messages) => {
    captured = messages;
    return new ReadableStream({
      start(c) {
        c.enqueue(
          new TextEncoder().encode(
            JSON.stringify({ message: { content: "D’accord." }, done: true }) +
              "\n",
          ),
        );
        c.close();
      },
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/conversations/1`;
  try {
    assert.equal((await (await fetch(base + "/embeddings")).json()).indexed, 0);
    const indexed = await fetch(base + "/embeddings", { method: "POST" });
    assert.equal(indexed.status, 200);
    assert.equal((await indexed.json()).indexed, 1);
    assert.equal(inputs[0].length, 1);
    assert.match(inputs[0][0], /vacarme/);
    const reply = await fetch(base + "/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message:
          '"Tu te souviens d’un endroit paisible ?" (secret intérieur) **[à: Alice] secret SMS**',
      }),
    });
    assert.equal(reply.status, 200);
    await reply.text();
    assert.deepEqual(inputs[1], ['"Tu te souviens d’un endroit paisible ?"']);
    assert.match(captured[0].content, /Le persona fuit le vacarme/);
    assert.doesNotMatch(
      captured.map((m) => m.content).join("\n"),
      /secret intérieur|secret SMS|secret non validé/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("chat:prompt affiche les identifiants avant le prompt sans appel Ollama", () => {
  const memory = add();
  const output = execFileSync(
    process.execPath,
    ["src/chat/check-prompt.ts", "1"],
    { env: process.env, encoding: "utf8" },
  );
  assert.ok(
    output.indexOf(`Identifiants des souvenirs sélectionnés : [${memory}]`) <
      output.indexOf("Prompt final :"),
  );
  assert.match(output, /SOUVENIRS VALIDÉS PERTINENTS/);
});

test("la section préserve la date et tous les messages récents sans métadonnées techniques", () => {
  add({ event_datetime: "2026-10-20", content: "Rendez-vous confirmé" });
  const enriched = {
    ...context,
    recentMessages: [
      {
        sequence_number: 1,
        sender_type: "persona" as const,
        content: "Message humain",
        sent_at: "2026-10-15",
      },
      {
        sequence_number: 2,
        sender_type: "character" as const,
        content: "Réponse passée",
        sent_at: "2026-10-15",
      },
      {
        sequence_number: 3,
        sender_type: "narrator" as const,
        content: "Scène établie",
        sent_at: "2026-10-15",
      },
    ],
  };
  const messages = buildModelMessages(
    enriched,
    "Question suivante",
    loadRelevantMemories(enriched, "rendez-vous"),
  );
  assert.match(messages[0].content, /2026-10-20/);
  assert.match(
    messages[0].content,
    /Information narrative établie : Scène établie/,
  );
  assert.equal(messages.filter((m) => m.role === "system").length, 1);
  assert.deepEqual(
    messages.slice(1).map((message) => message.content),
    ["Message humain", "Réponse passée", "Question suivante"],
  );
});

function prepareOldSourceMemory(reviewStatus: "approved" | "proposed") {
  const conversationId = Number(
    db
      .prepare(
        "INSERT INTO conversations(story_id, title) VALUES (?, 'Test mémoire hors fenêtre')",
      )
      .run(context.story.id).lastInsertRowid,
  );
  const source = "Je préfère les endroits paisibles pour nos sorties.";
  const sourceId = Number(
    db
      .prepare(
        `INSERT INTO messages(
    conversation_id, sequence_number, sender_type, persona_id, content)
    VALUES (?, 1, 'persona', ?, ?)`,
      )
      .run(conversationId, context.persona.id, source).lastInsertRowid,
  );
  for (let sequence = 2; sequence <= 15; sequence++) {
    db.prepare(
      `INSERT INTO messages(conversation_id, sequence_number, sender_type, content)
      VALUES (?, ?, 'narrator', ?)`,
    ).run(
      conversationId,
      sequence,
      `Étape narrative neutre numéro ${sequence}.`,
    );
  }
  const memoryId = add({
    content: source,
    review_status: reviewStatus,
    source_conversation_id: conversationId,
  });
  db.prepare(
    "INSERT INTO memory_sources(memory_id, message_id, source_excerpt) VALUES (?, ?, ?)",
  ).run(memoryId, sourceId, source);
  const current = loadConversationContext(conversationId);
  assert.equal(current.recentMessages.length, 12);
  assert.ok(
    current.recentMessages.every((message) => message.sequence_number > 1),
  );
  assert.ok(
    current.recentMessages.every(
      (message) => !message.content.includes(source),
    ),
  );
  return { current, memoryId, source };
}

test("V01 : un souvenir accepté revient par fallback après la sortie de sa source des messages récents", () => {
  const { current, memoryId, source } = prepareOldSourceMemory("approved");
  const question = "Où souhaiterais-tu passer la soirée ?";
  const withoutMemory = JSON.stringify(buildModelMessages(current, question));
  assert.ok(!withoutMemory.includes(source));
  const memories = loadRelevantMemories(current, question);
  assert.deepEqual(
    memories.map((memory) => memory.id),
    [memoryId],
  );
  const messages = buildModelMessages(current, question, memories);
  assert.ok(messages[0].content.includes(source));
  assert.ok(
    messages.slice(1).every((message) => !message.content.includes(source)),
  );
});

test("V01 : hors des messages récents, seule la correction validée est injectée et la source reste intacte", () => {
  const { current, memoryId, source } = prepareOldSourceMemory("proposed");
  const question = "Où souhaiterais-tu passer la soirée ?";
  assert.deepEqual(loadRelevantMemories(current, question), []);
  const corrected =
    "Le persona choisit des espaces silencieux pour les sorties à deux.";
  reviewMemory(memoryId, {
    decision: "correct",
    title: "Sorties à deux",
    content: corrected,
    reason: "Précision testée",
  });
  const memories = loadRelevantMemories(current, question);
  assert.deepEqual(
    memories.map((memory) => memory.id),
    [memoryId],
  );
  const prompt = JSON.stringify(
    buildModelMessages(current, question, memories),
  );
  assert.ok(prompt.includes(corrected));
  assert.ok(!prompt.includes(source));
  assert.equal(
    db
      .prepare("SELECT source_excerpt FROM memory_sources WHERE memory_id = ?")
      .get(memoryId)?.source_excerpt,
    source,
  );
  assert.equal(
    db
      .prepare(
        "SELECT previous_content FROM memory_reviews WHERE memory_id = ?",
      )
      .get(memoryId)?.previous_content,
    source,
  );
});
