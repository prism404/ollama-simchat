import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import type { generateStructuredReply } from "../ollama/client.ts";
import type { AddressInfo } from "node:net";
const directory = mkdtempSync(join(tmpdir(), "simchat-learning-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { openDatabase } = await import("../db/connection.ts");
const { migrateDatabase, supportedSchemaVersion, CURRENT_SCHEMA_VERSION } =
  await import("../db/migrations.ts");
const { saveCharacter, startStory } =
  await import("../db/character-repository.ts");
const { saveCharacterMessage, savePersonaMessage, loadConversationContext } =
  await import("../db/chat-repository.ts");
const { saveSecondaryActor, buildSecondaryTurn } =
  await import("../db/secondary-cast.ts");
const {
  proposeSecondaryLearning,
  reviewSecondaryLearning,
  getSecondaryLearning,
  nextSecondaryLearning,
} = await import("./secondary-learning.ts");
const { buildModelMessages } = await import("../chat/prompt-builder.ts");
const { analyzeConflicts, getConflicts, reviewConflict } =
  await import("./conflicts.ts");
const { createAppServer } = await import("../server.ts");
const db = openDatabase();
const character = saveCharacter({ name: "Heeju" });
const names = { main: "Heeju", persona: "Rina" };
const story = () =>
  startStory(character.id, {
    title: "Test",
    personaName: "Rina",
    scene: "Café",
  }).conversationId;
const result = (memories: unknown[], done = true) =>
  ({
    model: "mock",
    content: JSON.stringify({ memories }),
    done,
    metrics: {},
    totalDurationMs: 1,
  }) as Awaited<ReturnType<typeof generateStructuredReply>>;
test("contradictions individuelles : sources visibles, acteur isolé et archivage audité", async () => {
  const c = story(),
    persona = loadConversationContext(c).persona.id;
  const a = saveSecondaryActor(c, { name: "Mina", present: true }).actors[0];
  const s1 = savePersonaMessage(
    c,
    persona,
    '"Ma sœur vit à Osaka." (PRIVATE THOUGHT)',
  );
  const s2 = savePersonaMessage(c, persona, '"Ma sœur vit à Kyoto."');
  const b = saveSecondaryActor(c, { name: "Jin", present: true }).actors[1];
  const memories = await proposeSecondaryLearning(
    c,
    a.id,
    names,
    undefined,
    undefined,
    async () =>
      result([
        {
          kind: "fact",
          content: "Sa sœur vit à Osaka.",
          importance: 4,
          sourceIds: [s1.id],
        },
        {
          kind: "fact",
          content: "Sa sœur vit à Kyoto.",
          importance: 4,
          sourceIds: [s2.id],
        },
      ]),
  );
  for (const m of memories.memories)
    reviewSecondaryLearning(c, a.id, m.id, { decision: "accepted" });
  const analyzed = await analyzeConflicts(
    c,
    a.id,
    undefined,
    undefined,
    async ({ messages }) => {
      assert.ok(!JSON.stringify(messages).includes("PRIVATE THOUGHT"));
      return {
        ...result([]),
        content: JSON.stringify({
          findings: [
            {
              pair: 1,
              classification: "contradiction",
              category: "fact",
              severity: 3,
              explanation: "Deux lieux",
              suggestion: "Vérifier la date",
            },
          ],
        }),
      };
    },
  );
  assert.equal(analyzed.reports.length, 1);
  assert.equal(getConflicts(c, b.id).reports.length, 0);
  assert.equal(getConflicts(c).reports.length, 0);
  assert.throws(
    () => reviewConflict(c, b.id, analyzed.reports[0].id, "keep_left"),
    /introuvable/,
  );
  reviewConflict(c, a.id, analyzed.reports[0].id, "keep_left");
  assert.equal(
    getSecondaryLearning(c, a.id).memories.find(
      (m) => m.id === analyzed.reports[0].right.id,
    )?.status,
    "archived",
  );
});
after(() => {
  db.close();
  rmSync(directory, { recursive: true, force: true });
});
test("migration v9 → v10 : fiches, périodes de présence et historique conservés", () => {
  assert.equal(
    supportedSchemaVersion(String(CURRENT_SCHEMA_VERSION)),
    CURRENT_SCHEMA_VERSION,
  );
  for (const invalid of [
    null,
    "01",
    "0",
    String(CURRENT_SCHEMA_VERSION + 1),
    "1.5",
    "1e0",
    1,
  ])
    assert.equal(supportedSchemaVersion(invalid), null);
  const c = story();
  const actor = saveSecondaryActor(c, {
    name: "Mina",
    present: true,
    privateKnowledge: "Fiche existante",
  }).actors[0];
  saveCharacterMessage(c, character.id, "Message existant");
  const copy = new DatabaseSync(":memory:");
  try {
    copy.exec(
      readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"),
    );
    migrateDatabase(copy);
    copy.exec(
      "DROP TABLE flashback_memory_transfers; DROP TABLE story_flashbacks; DROP TRIGGER messages_narrative_time_insert; DROP TABLE story_time_markers; ALTER TABLE messages DROP COLUMN narrative_time; DROP TABLE memory_conflict_checks; DROP TABLE secondary_memory_reviews; DROP TABLE secondary_memory_sources; DROP TABLE secondary_memories; DROP TABLE secondary_analyzed_messages; UPDATE app_meta SET value='9' WHERE key='schema_version'",
    );
    copy.exec(
      "INSERT INTO stories(id,title) VALUES(90,'Histoire'); INSERT INTO conversations(id,story_id,title) VALUES(90,90,'Chat'); INSERT INTO conversation_secondary_cast(id,conversation_id,name,private_knowledge,present_since) VALUES(90,90,'Mina','Fiche existante',1); INSERT INTO secondary_presence_intervals(actor_id,start_sequence) VALUES(90,1); INSERT INTO messages(conversation_id,sequence_number,sender_type,content) VALUES(90,1,'narrator','Message existant')",
    );
    migrateDatabase(copy);
    migrateDatabase(copy);
    assert.equal(
      copy
        .prepare("SELECT value FROM app_meta WHERE key='schema_version'")
        .get()?.value,
      "16",
    );
    assert.equal(
      copy
        .prepare(
          "SELECT private_knowledge FROM conversation_secondary_cast WHERE id=90",
        )
        .get()?.private_knowledge,
      "Fiche existante",
    );
    assert.equal(
      copy
        .prepare("SELECT COUNT(*) AS n FROM secondary_presence_intervals")
        .get()?.n,
      1,
    );
    assert.equal(
      copy.prepare("SELECT COUNT(*) AS n FROM messages").get()?.n,
      1,
    );
    assert.equal(copy.prepare("PRAGMA foreign_key_check").all().length, 0);
  } finally {
    copy.close();
  }
  assert.equal(getSecondaryLearning(c, actor.id).remaining, 1);
});
test("apprentissage durable : sources visibles, validation, rappel hors fenêtre, isolation et absence", async () => {
  const c = story(),
    other = story();
  const persona = loadConversationContext(c).persona.id;
  saveCharacterMessage(c, character.id, "SECRET AVANT");
  const a = saveSecondaryActor(c, { name: "Mina", present: true }).actors[0];
  const fact = savePersonaMessage(
    c,
    persona,
    '"Ma sœur vit à Osaka." (SECRET PENSÉE) **SECRET SMS**',
  );
  saveSecondaryActor(c, { id: a.id, present: false });
  saveCharacterMessage(c, character.id, "SECRET ABSENCE");
  const b = saveSecondaryActor(c, { name: "Jin", present: true }).actors[1];
  saveSecondaryActor(c, { id: a.id, present: true });
  saveCharacterMessage(c, character.id, "Bonjour");
  const p = {
    kind: "fact",
    content: "Rina a une sœur qui vit à Osaka.",
    importance: 4,
    sourceIds: [fact.id],
  };
  const generated = await proposeSecondaryLearning(
    c,
    a.id,
    names,
    undefined,
    undefined,
    async ({ messages }) => {
      const prompt = JSON.stringify(messages);
      for (const s of [
        "SECRET AVANT",
        "SECRET PENSÉE",
        "SECRET SMS",
        "SECRET ABSENCE",
      ])
        assert.ok(!prompt.includes(s));
      assert.ok(prompt.includes("Osaka"));
      return result([p, p]);
    },
  );
  assert.equal(generated.memories.length, 1);
  assert.equal(generated.remaining, 0);
  assert.equal(generated.memories[0].status, "pending");
  assert.ok(
    !JSON.stringify(
      buildSecondaryTurn(c, a.id, "Osaka", names).messages[0],
    ).includes(p.content),
  );
  const id = generated.memories[0].id;
  reviewSecondaryLearning(c, a.id, id, {
    decision: "corrected",
    content: "Rina a une sœur installée à Osaka.",
  });
  for (let i = 0; i < 15; i++)
    saveCharacterMessage(c, character.id, `Bavardage ${i}`);
  const recalled = JSON.stringify(
    buildSecondaryTurn(c, a.id, "Osaka", names).messages,
  );
  assert.ok(recalled.includes("sœur installée à Osaka"));
  assert.ok(!recalled.includes("Ma sœur vit"));
  assert.ok(
    !JSON.stringify(
      buildSecondaryTurn(c, b.id, "Osaka", names).messages,
    ).includes("sœur installée à Osaka"),
  );
  assert.ok(
    !JSON.stringify(
      buildModelMessages(loadConversationContext(c), "Osaka"),
    ).includes("sœur installée à Osaka"),
  );
  assert.throws(() => getSecondaryLearning(other, a.id));
  assert.throws(() =>
    reviewSecondaryLearning(c, b.id, id, { decision: "archived" }),
  );
  assert.equal(nextSecondaryLearning(c), a.id);
  db.prepare(
    "INSERT INTO messages(conversation_id,sequence_number,sender_type,persona_id,content,supersedes_message_id) VALUES(?,999,'persona',?,'Correction',?)",
  ).run(c, persona, fact.id);
  assert.equal(getSecondaryLearning(c, a.id).memories[0].stale, true);
  assert.ok(
    !JSON.stringify(
      buildSecondaryTurn(c, a.id, "Osaka", names).messages,
    ).includes("sœur installée à Osaka"),
  );
  reviewSecondaryLearning(c, a.id, id, { decision: "archived" });
  assert.equal(getSecondaryLearning(c, a.id).memories[0].reviews.length, 2);
});
test("analyse : source étrangère, flux tronqué et annulation ne marquent pas les messages ; lot vide marqué", async () => {
  const c = story(),
    a = saveSecondaryActor(c, { name: "Mina", present: true }).actors[0];
  const msg = saveCharacterMessage(c, character.id, "Je viendrai samedi.");
  const foreign = saveCharacterMessage(story(), character.id, "Autre histoire");
  const p = {
    kind: "promise",
    content: "Heeju viendra samedi.",
    importance: 4,
    sourceIds: [msg.id],
  };
  await assert.rejects(
    proposeSecondaryLearning(c, a.id, names, undefined, undefined, async () =>
      result([{ ...p, sourceIds: [foreign.id] }]),
    ),
  );
  assert.equal(getSecondaryLearning(c, a.id).remaining, 1);
  await assert.rejects(
    proposeSecondaryLearning(c, a.id, names, undefined, undefined, async () =>
      result([p], false),
    ),
  );
  assert.equal(getSecondaryLearning(c, a.id).remaining, 1);
  const controller = new AbortController();
  await assert.rejects(
    proposeSecondaryLearning(
      c,
      a.id,
      names,
      undefined,
      controller.signal,
      async () => {
        controller.abort();
        return result([p]);
      },
    ),
  );
  assert.equal(getSecondaryLearning(c, a.id).remaining, 1);
  await proposeSecondaryLearning(
    c,
    a.id,
    names,
    undefined,
    undefined,
    async () => result([]),
  );
  assert.equal(getSecondaryLearning(c, a.id).remaining, 0);
  saveCharacterMessage(c, character.id, "(Privé uniquement)");
  let calls = 0;
  await proposeSecondaryLearning(
    c,
    a.id,
    names,
    undefined,
    undefined,
    async () => {
      calls++;
      return result([]);
    },
  );
  assert.equal(calls, 0);
  assert.equal(getSecondaryLearning(c, a.id).remaining, 0);
});
test("API : liste et review isolées, validation et refus auditables", async () => {
  const c = story(),
    a = saveSecondaryActor(c, { name: "Mina", present: true }).actors[0];
  const msg = saveCharacterMessage(c, character.id, "Je viendrai samedi.");
  const data = await proposeSecondaryLearning(
    c,
    a.id,
    names,
    undefined,
    undefined,
    async () =>
      result([
        {
          kind: "promise",
          content: "Heeju promet de venir samedi.",
          importance: 4,
          sourceIds: [msg.id],
        },
        {
          kind: "belief",
          content: "Heeju pourrait venir samedi.",
          importance: 2,
          sourceIds: [msg.id],
        },
      ]),
  );
  const server = createAppServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/conversations`;
  const path = `${root}/${c}/secondary-cast/${a.id}/memories`;
  const post = (path: string, body: unknown) =>
    fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  try {
    const r = await fetch(path);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).memories.length, 2);
    const other = story();
    assert.equal(
      (await fetch(`${root}/${other}/secondary-cast/${a.id}/memories`)).status,
      404,
    );
    const promise = data.memories.find((m) => m.kind === "promise")!,
      belief = data.memories.find((m) => m.kind === "belief")!;
    assert.equal(
      (await post(`${path}/${promise.id}/review`, { decision: "accepted" }))
        .status,
      200,
    );
    assert.equal(
      (await post(`${path}/${belief.id}/review`, { decision: "rejected" }))
        .status,
      200,
    );
    const final = getSecondaryLearning(c, a.id);
    assert.equal(
      final.memories.find((m) => m.id === belief.id)?.reviews.length,
      1,
    );
    const prompt = JSON.stringify(
      buildSecondaryTurn(c, a.id, "samedi", names).messages[0],
    );
    assert.ok(prompt.includes(promise.content));
    assert.ok(!prompt.includes(belief.content));
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});
