import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync, readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  CONTEXT_CEILING,
  CONTEXT_TARGET,
  estimateMessagesTokens,
  MAX_CHAT_CONTEXT_LENGTH,
} from "../chat/context-budget.ts";
import type { OllamaMessage } from "../ollama/client.ts";

const directory = mkdtempSync(join(tmpdir(), "simchat-summary-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
process.env.OLLAMA_MODEL = "test:9b";
let output = { summary: "Rendez-vous au parc confirmé." };
let doneReason = "stop";
let captured: { model: string; messages: OllamaMessage[] }[] = [];
let hold: Promise<void> | null = null;
const mock = createServer(async (req, res) => {
  if (req.url === "/api/ps") return res.end(JSON.stringify({ models: [] }));
  if (req.url !== "/api/chat") return res.writeHead(404).end();
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  captured.push(body);
  if (hold) await hold;
  res.end(
    JSON.stringify({
      model: body.model,
      done: true,
      done_reason: doneReason,
      message: { content: JSON.stringify(output) },
    }),
  );
});
await new Promise<void>((r) => mock.listen(0, "127.0.0.1", r));
process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${(mock.address() as AddressInfo).port}`;
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { openDatabase } = await import("../db/connection.ts");
const { saveCharacter, startStory } =
  await import("../db/character-repository.ts");
const { loadConversationContext } = await import("../db/chat-repository.ts");
const { buildBudgetedMessages, buildModelMessages, buildPermanentPrompt } =
  await import("../chat/prompt-builder.ts");
const { createAppServer } = await import("../server.ts");
const db = openDatabase();
let dialoguePrompt: OllamaMessage[] = [];
const server = createAppServer(undefined, async (messages) => {
  dialoguePrompt = messages;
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
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(async () => {
  await Promise.all(
    [server, mock].map((s) => new Promise<void>((r) => s.close(() => r()))),
  );
  db.close();
  rmSync(directory, { recursive: true, force: true });
});
function append(
  id: number,
  n: number,
  content = `Échange n°${n}`,
  supersedes: number | null = null,
) {
  return Number(
    db
      .prepare(
        "INSERT INTO messages(conversation_id,sequence_number,sender_type,content,supersedes_message_id) VALUES(?,?,'narrator',?,?)",
      )
      .run(id, n, content, supersedes).lastInsertRowid,
  );
}
function fixture(n: number) {
  const c = saveCharacter({
    name: "Heeju",
    description: "Fait permanent",
    boundaries: "Limite permanente",
  });
  const { conversationId: id } = startStory(c.id, {
    title: "Histoire test",
    personaName: "Rina",
    location: "Café",
    scene: "Rencontre",
  });
  const first = n ? append(id, 1, "Ancien rendez-vous") : null;
  for (let i = 2; i <= n; i++) append(id, i);
  return { id, first };
}
async function request(id: number, suffix = "", body?: unknown) {
  const r = await fetch(
    `${root}/api/conversations/${id}/summaries${suffix}`,
    body === undefined
      ? undefined
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  return { status: r.status, body: await r.json() };
}
const prompt = (id: number) =>
  buildModelMessages(loadConversationContext(id), "Bonjour")[0].content;

test("migration v6 → v9 et sauvegarde SQLite lisible : sources, images et messages préservés", () => {
  const path = join(directory, "legacy-v6.db");
  const old = new DatabaseSync(path);
  for (const filename of [
    "schema.sql",
    "migrations/002-memory-review.sql",
    "migrations/003-character-images.sql",
    "migrations/004-avatar-crop.sql",
    "migrations/005-persona-images.sql",
    "migrations/006-story-setup.sql",
  ])
    old.exec(
      readFileSync(new URL(`../db/${filename}`, import.meta.url), "utf8"),
    );
  old.exec(`UPDATE app_meta SET value='6' WHERE key='schema_version';
    INSERT INTO characters(id,name) VALUES(1,'Personnage conservé');
    INSERT INTO stories(id,title) VALUES(1,'Histoire');
    INSERT INTO conversations(id,story_id) VALUES(1,1);
    INSERT INTO messages(id,conversation_id,sequence_number,sender_type,content) VALUES(1,1,1,'narrator','Message conservé');
    INSERT INTO summary_versions(id,story_id,summary_type,version_number,content) VALUES(1,1,'rolling',1,'Résumé précédent'),(2,1,'rolling',2,'Résumé suivant');
    INSERT INTO summary_sources VALUES(2,1,1,1,1);
    INSERT INTO character_images(character_id,name,mime_type,image_data) VALUES(1,'Image','image/png',x'89504e470d0a1a0a');`);
  const before = old.prepare("SELECT * FROM summary_sources").all();
  const images = old.prepare("SELECT * FROM character_images").all();
  old.close();
  const env = { ...process.env, CHARACTER_CHAT_DB: path };
  execFileSync(process.execPath, ["src/db/init.ts"], { env });
  execFileSync(process.execPath, ["src/db/init.ts"], { env });
  const backups = readdirSync(directory).filter((name) =>
    name.startsWith("legacy-v6.db.backup-v6-"),
  );
  assert.equal(backups.length, 1);
  const restored = new DatabaseSync(join(directory, backups[0]), {
    readOnly: true,
  });
  const migrated = new DatabaseSync(path);
  try {
    assert.equal(
      restored
        .prepare("SELECT value FROM app_meta WHERE key='schema_version'")
        .get()?.value,
      "6",
    );
    assert.equal(
      migrated
        .prepare("SELECT value FROM app_meta WHERE key='schema_version'")
        .get()?.value,
      "16",
    );
    assert.deepEqual(
      restored.prepare("SELECT * FROM summary_sources").all(),
      before,
    );
    assert.deepEqual(
      migrated
        .prepare(
          "SELECT summary_id,source_summary_id,source_conversation_id,source_message_start_id,source_message_end_id FROM summary_sources",
        )
        .all(),
      before,
    );
    assert.deepEqual(
      migrated.prepare("SELECT * FROM character_images").all(),
      images,
    );
    assert.equal(
      migrated.prepare("SELECT content FROM messages").get()?.content,
      "Message conservé",
    );
    assert.equal(
      restored.prepare("PRAGMA integrity_check").get()?.integrity_check,
      "ok",
    );
    assert.deepEqual(migrated.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    restored.close();
    migrated.close();
  }
});

test("synthèse incrémentale : lot ancien, validation, version corrigée, refus, isolation et sources", async () => {
  const { id } = fixture(60);
  const other = fixture(20).id;
  const before = db
    .prepare("SELECT * FROM messages WHERE conversation_id=? ORDER BY id")
    .all(id);
  const first = await request(id, "/propose", { model: "test:other" });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(captured.at(-1)?.model, "test:other");
  assert.equal(first.body.pending.messageCount, 32);
  assert.equal(first.body.pending.fromSequence, 1);
  assert.equal(first.body.pending.throughSequence, 32);
  assert.equal(first.body.pending.sources[0].content, "Ancien rendez-vous");
  assert.equal(first.body.active, null);
  assert.doesNotMatch(prompt(id), /Rendez-vous au parc confirmé/);
  assert.equal((await request(id, "/propose", {})).status, 409);
  assert.equal(
    (
      await request(other, `/${first.body.pending.id}/review`, {
        decision: "accept",
      })
    ).status,
    404,
  );
  const approved = await request(id, `/${first.body.pending.id}/review`, {
    decision: "accept",
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.body.remainingMessages, 16);
  assert.match(prompt(id), /Rendez-vous au parc confirmé/);
  assert.doesNotMatch(prompt(other), /Rendez-vous au parc confirmé/);
  output = { summary: "Proposition modifiée par erreur" };
  const second = await request(id, "/propose", {});
  const input = JSON.parse(captured.at(-1)!.messages[1].content);
  assert.equal(input.synthesePrecedente, "Rendez-vous au parc confirmé.");
  assert.equal(input.nouveauxMessages[0].sequence, 33);
  assert.equal(input.nouveauxMessages.at(-1).sequence, 48);
  assert.equal(second.body.pending.messageCount, 16);
  const corrected = await request(id, `/${second.body.pending.id}/review`, {
    decision: "correct",
    content: "Rendez-vous samedi, lieu à confirmer.",
  });
  assert.equal(corrected.status, 200, JSON.stringify(corrected.body));
  assert.equal(corrected.body.remainingMessages, 0);
  assert.equal(corrected.body.history.length, 3);
  assert.equal(
    corrected.body.history[1].content,
    "Proposition modifiée par erreur",
  );
  assert.equal(corrected.body.history[1].status, "superseded");
  assert.match(prompt(id), /Rendez-vous samedi, lieu à confirmer/);
  assert.doesNotMatch(
    prompt(id),
    /Proposition modifiée par erreur|Rendez-vous au parc confirmé/,
  );
  assert.deepEqual(
    db
      .prepare("SELECT * FROM messages WHERE conversation_id=? ORDER BY id")
      .all(id),
    before,
  );
  const calls = captured.length;
  assert.equal((await request(id, "/propose", {})).body.pending, null);
  assert.equal(captured.length, calls);
  append(id, 61);
  const third = await request(id, "/propose", {});
  assert.equal(third.body.pending.fromSequence, 49);
  const refused = await request(id, `/${third.body.pending.id}/review`, {
    decision: "reject",
  });
  assert.equal(refused.body.remainingMessages, 1);
  assert.equal(refused.body.active.id, corrected.body.active.id);
  assert.equal(refused.body.pending, null);
  assert.equal(
    (
      await request(id, `/${third.body.pending.id}/review`, {
        decision: "accept",
      })
    ).status,
    409,
  );
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM summary_sources WHERE source_conversation_id=?",
      )
      .get(id)?.n,
    4,
  );
  const chat = await fetch(`${root}/api/conversations/${id}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Où est notre rendez-vous ?" }),
  });
  assert.equal(chat.status, 200);
  assert.equal(await chat.text(), "Réponse simulée");
  assert.match(
    dialoguePrompt[0].content,
    /Rendez-vous samedi, lieu à confirmer/,
  );
  assert.doesNotMatch(
    dialoguePrompt[0].content,
    /Proposition modifiée par erreur/,
  );
  assert.equal(
    captured.length,
    calls + 1,
    "le chat ne provoque aucune nouvelle synthèse",
  );
});

test("correction d’une source : invalidation en attente puis invalidation du cumul validé", async () => {
  const { id, first } = fixture(50);
  output = { summary: "Résumé ancien à vérifier" };
  const firstDraft = (await request(id, "/propose", {})).body.pending;
  append(id, 51, "Correction du premier échange", first);
  assert.equal((await request(id)).body.pending.stale, true);
  assert.equal(
    (await request(id, `/${firstDraft.id}/review`, { decision: "accept" }))
      .status,
    409,
  );
  await request(id, `/${firstDraft.id}/review`, { decision: "reject" });
  const rebuild = (await request(id, "/propose", {})).body.pending;
  assert.equal(rebuild.fromSequence, 2);
  assert.equal(
    (await request(id, `/${rebuild.id}/review`, { decision: "accept" })).status,
    200,
  );
  assert.match(prompt(id), /Résumé ancien à vérifier/);
  append(id, 52, "Nouvelle correction", rebuild.sources[0].id);
  assert.equal((await request(id)).body.invalidated, true);
  assert.doesNotMatch(prompt(id), /Résumé ancien à vérifier/);
  const context = loadConversationContext(id, 100);
  assert.ok(
    !context.recentMessages.some(
      (m) => m.sequence_number === 1 || m.sequence_number === 2,
    ),
  );
});

test("pas d’écriture en cas de réponse tronquée, erreur SQL ou double analyse", async () => {
  const { id } = fixture(50);
  const before = db
    .prepare("SELECT COUNT(*) AS n FROM summary_versions")
    .get()?.n;
  doneReason = "length";
  assert.equal((await request(id, "/propose", {})).status, 502);
  doneReason = "stop";
  db.exec(
    "CREATE TRIGGER fail_summary BEFORE INSERT ON summary_sources BEGIN SELECT RAISE(ABORT,'test'); END",
  );
  try {
    assert.equal((await request(id, "/propose", {})).status, 502);
  } finally {
    db.exec("DROP TRIGGER fail_summary");
  }
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM summary_versions").get()?.n,
    before,
  );
  let release!: () => void;
  hold = new Promise<void>((r) => {
    release = r;
  });
  const calls = captured.length;
  const running = request(id, "/propose", {});
  try {
    for (let i = 0; i < 100 && captured.length === calls; i++)
      await new Promise((r) => setTimeout(r, 5));
    assert.ok(captured.length > calls);
    assert.equal((await request(id, "/propose", {})).status, 409);
  } finally {
    release();
    hold = null;
  }
  assert.equal((await running).status, 200);
});

test("budget de contexte : compaction sans altérer la fiche ni les messages récents et refus explicite des excès", async () => {
  const { id } = fixture(14);
  const ctx = loadConversationContext(id);
  const enriched = {
    ...ctx,
    dialogueExamples: Array.from({ length: 3 }, () => ({
      situation_description: "Situation ".repeat(600),
      user_message: null,
      ideal_response: "Réponse exemple",
      response_strategy: "Style",
      anti_pattern: "Défaut",
    })),
  };
  const old = buildModelMessages(enriched, "Message exact");
  const budget = buildBudgetedMessages(enriched, "Message exact");
  assert.ok(estimateMessagesTokens(old) > CONTEXT_TARGET);
  assert.ok(budget.stats.estimatedPromptTokens <= CONTEXT_CEILING);
  assert.ok(budget.stats.omittedExamples > 0);
  assert.match(budget.messages[0].content, /Fait permanent/);
  assert.match(budget.messages[0].content, /Limite permanente/);
  assert.deepEqual(budget.messages.slice(1), old.slice(1));
  const response = await fetch(`${root}/api/conversations/${id}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Long ".repeat(10000) }),
  });
  assert.equal(response.status, 422);
  assert.equal(
    db
      .prepare("SELECT COUNT(*) AS n FROM messages WHERE conversation_id=?")
      .get(id)?.n,
    14,
  );
});

test("contexte étendu : fiche longue et historique restent intacts, envoi accepté au-delà de 8192", async () => {
  const { id } = fixture(12);
  const longMessage = "Repère narratif précis. ".repeat(110);
  db.prepare("UPDATE messages SET content=? WHERE conversation_id=?").run(
    longMessage,
    id,
  );
  const ctx = loadConversationContext(id);
  const budget = buildBudgetedMessages(ctx, "Message exact");
  assert.ok(budget.stats.estimatedPromptTokens > CONTEXT_CEILING);
  assert.ok(
    budget.stats.contextLength > 8192 &&
      budget.stats.contextLength <= MAX_CHAT_CONTEXT_LENGTH,
  );
  assert.equal(budget.stats.omittedRecentMessages, 0);
  assert.deepEqual(
    budget.messages.slice(1),
    buildModelMessages(ctx, "Message exact").slice(1),
  );
  const response = await fetch(`${root}/api/conversations/${id}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Message exact" }),
  });
  assert.equal(response.status, 200);
  await response.text();
  assert.deepEqual(dialoguePrompt, budget.messages);
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM messages WHERE conversation_id=? AND content=?",
      )
      .get(id, longMessage)?.n,
    12,
  );
});

test("contexte extrême : seuls les échanges les plus anciens sont écartés du prompt", () => {
  const { id } = fixture(12);
  const ctx = loadConversationContext(id);
  const long = {
    ...ctx,
    recentMessages: ctx.recentMessages.map((m, i) => ({
      ...m,
      content: `Échange ${i} : ` + "Un fait narratif. ".repeat(400),
    })),
  };
  const budget = buildBudgetedMessages(long, "Dernier message exact");
  assert.ok(budget.stats.omittedRecentMessages > 0);
  assert.ok(budget.stats.contextLength <= MAX_CHAT_CONTEXT_LENGTH);
  assert.match(budget.messages[0].content, /Fait permanent/);
  assert.equal(budget.messages.at(-1)?.content, "Dernier message exact");
  assert.match(budget.messages.at(-2)?.content ?? "", /Échange 11/);
  assert.equal(long.recentMessages.length, 12);
});

test("fiche détaillée volumineuse : extraits stables, limites et dernier tour complets", () => {
  const { id } = fixture(12);
  const ctx = loadConversationContext(id);
  const profile = [
    "Identité et quotidien :\n" + "Description quotidienne. ".repeat(220),
    "Apparence physique :\n" + "Description visuelle. ".repeat(130),
    "Passé établi :\n" + "Repère passé. ".repeat(250),
    "Limites et besoins :\nLimite persona intacte",
    "Ce qui reste privé ou à découvrir :\nSecret persona intact",
  ].join("\n\n");
  const detailed = {
    ...ctx,
    persona: {
      ...ctx.persona,
      profile,
      description: "Présentation détaillée. ".repeat(180),
    },
    character: {
      ...ctx.character,
      core: {
        ...ctx.character.core,
        identity: { description: "Biographie détaillée. ".repeat(210) },
        immutableFacts: ["Fait immuable intact"],
        personality: { fundamental: ["Réservé", "Observateur"] },
      },
    },
    scene: {
      ...ctx.scene,
      summary:
        "Début canonique. " +
        "Ancien repère. ".repeat(350) +
        "Fin canonique importante.",
    },
  };
  const original = JSON.stringify(detailed);
  const raw = buildModelMessages(detailed, "Dernier message exact");
  const budget = buildBudgetedMessages(detailed, "Dernier message exact");
  const again = buildBudgetedMessages(
    { ...detailed, scene: { ...detailed.scene, location: "Nouveau lieu" } },
    "Salut",
  );
  assert.ok(budget.stats.compactProfile);
  assert.ok(budget.stats.compactContinuity);
  assert.equal(budget.stats.omittedRecentMessages, 0);
  assert.ok(
    budget.stats.estimatedPromptTokens < estimateMessagesTokens(raw) * 0.65,
  );
  assert.equal(budget.stats.contextLength, 8192);
  assert.equal(
    budget.stats.permanentPromptTokens,
    again.stats.permanentPromptTokens,
  );
  for (const value of [
    "Limite persona intacte",
    "Secret persona intact",
    "Fait immuable intact",
    "Limite permanente",
    "Observateur",
    "Début canonique",
    "Fin canonique importante",
  ])
    assert.ok(budget.messages[0].content.includes(value), value);
  assert.equal(budget.messages.at(-1)?.content, "Dernier message exact");
  assert.equal(JSON.stringify(detailed), original);
});

test("séparation : départ conservé hors fenêtre, actions privées masquées, SMS et retrouvailles accessibles", () => {
  const { id } = fixture(0);
  const persona = loadConversationContext(id).persona.id;
  const insert = db.prepare(
    "INSERT INTO messages(conversation_id,sequence_number,persona_id,sender_type,content) VALUES(?,?,?, 'persona', ?)",
  );
  insert.run(
    id,
    1,
    persona,
    "*Je pars du bureau pour aller chercher mon ramen sans Heeju*",
  );
  for (let i = 2; i <= 15; i++)
    insert.run(id, i, persona, `*Action hors champ ${i}*`);
  const ctx = loadConversationContext(id);
  assert.equal(ctx.spatialSeed, "apart");
  const budget = buildBudgetedMessages(
    ctx,
    "*Il y avait du monde mais je le pris à emporter* **Je reviens bientôt**",
  );
  assert.match(budget.messages[0].content, /vous êtes séparés/);
  assert.doesNotMatch(
    JSON.stringify(budget.messages),
    /Action hors champ|pris à emporter/,
  );
  assert.equal(budget.messages.at(-1)?.content, "**Je reviens bientôt**");
  const reunion = buildModelMessages(ctx, "*Je rejoins Heeju.* Bonjour !");
  assert.match(reunion[0].content, /a rejoint le personnage/);
  assert.match(reunion.at(-1)?.content ?? "", /Bonjour !/);
  const other = fixture(0);
  assert.equal(loadConversationContext(other.id).spatialSeed, "unknown");
});

test("pensées, paroles ou projets de départ ne changent pas la présence", () => {
  const { id } = fixture(0);
  const ctx = loadConversationContext(id);
  const messages = buildModelMessages(
    ctx,
    '(Je pars sans Heeju) "Je quitte le bureau" *Je ne quitte pas le bureau.*',
  );
  assert.doesNotMatch(messages[0].content, /PRÉSENCE ACTUELLE/);
  assert.match(messages.at(-1)?.content ?? "", /Je quitte le bureau/);
});

test("préfixe permanent identique malgré les changements de scène, mémoire, évolution et initiative", () => {
  const { id } = fixture(2);
  const context = {
    ...loadConversationContext(id),
    dialogueExamples: [
      {
        situation_description: "Une plaisanterie",
        user_message: "Salut",
        ideal_response: "Tiens, te voilà.",
        response_strategy: "Humour discret",
        anti_pattern: "Exagération",
      },
    ],
  };
  const before = buildBudgetedMessages(context, "Bonjour");
  const changed = {
    ...context,
    scene: {
      ...context.scene,
      location: "Nouveau lieu",
      summary: "Récapitulatif actualisé",
    },
    relationship: { ...context.relationship, label: "Nouvelle relation" },
    evolution: {
      version: 2,
      summary: "Évolution validée",
      mood: [],
      goals: [],
      relationship: [],
      lessons: [],
    },
    rollingSummary: {
      content: "Synthèse récente",
      throughSequence: 1,
      version: 1,
    },
    autonomy: {
      ...context.autonomy,
      storyTime: "2026-01-01T10:00",
      turns: 10,
      sinceInitiative: 8,
    },
  };
  const after = buildBudgetedMessages(
    changed,
    "Question précise " + "détail ".repeat(900),
    [
      {
        id: 1,
        memoryType: "event",
        scope: "story",
        title: "Rendez-vous",
        content: "Souvenir sélectionné",
        eventDatetime: null,
      },
    ],
    (ctx, msg, memories) => buildModelMessages(ctx, msg, memories, true),
  );
  const prefix = buildPermanentPrompt(context);
  assert.ok(before.messages[0].content.startsWith(prefix + "\n\n"));
  assert.ok(after.messages[0].content.startsWith(prefix + "\n\n"));
  assert.equal(
    after.stats.permanentPromptTokens,
    before.stats.permanentPromptTokens,
  );
  assert.equal(before.stats.omittedExamples, 0);
  assert.equal(after.stats.omittedExamples, 0);
  for (const text of [
    "Nouveau lieu",
    "Nouvelle relation",
    "Évolution validée",
    "Synthèse récente",
    "Récapitulatif actualisé",
    "Souvenir sélectionné",
    "2026-01-01T10:00",
  ]) {
    assert.ok(after.messages[0].content.includes(text));
    assert.ok(!prefix.includes(text));
  }
  assert.notEqual(
    after.stats.evolvingPromptTokens,
    before.stats.evolvingPromptTokens,
  );
  assert.notEqual(
    buildPermanentPrompt({
      ...context,
      character: { ...context.character, name: "Autre personnage" },
    }),
    prefix,
  );
  assert.notEqual(
    buildPermanentPrompt({ ...context, isFlashback: true }),
    prefix,
  );
});
