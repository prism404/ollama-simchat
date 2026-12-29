import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";

const directory = mkdtempSync(join(tmpdir(), "simchat-flashbacks-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { openDatabase } = await import("../db/connection.ts");
const { saveCharacter, startStory } =
  await import("../db/character-repository.ts");
const { loadConversationContext, savePersonaMessage } =
  await import("../db/chat-repository.ts");
const { createFlashback, getFlashbacks, transferFlashbackMemory } =
  await import("../db/flashback-repository.ts");
const { updateAutonomy } = await import("../db/autonomy-repository.ts");
const { saveMemoryProposals, loadMemoryExtractionContext, reviewMemory } =
  await import("./memory-repository.ts");
const { loadRelevantMemories } = await import("./memory-retrieval.ts");
const { embeddingStatus, indexMemories, semanticIds } =
  await import("./embeddings.ts");
const { buildModelMessages } = await import("../chat/prompt-builder.ts");
const { listConversations } = await import("../db/web-repository.ts");
const { createAppServer } = await import("../server.ts");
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
  const { conversationId: past } = createFlashback(parent, form);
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
  assert.equal(pastCtx.autonomy.storyTime, form.startsAt);
  assert.equal(pastCtx.recentMessages.length, 0);
  const prompt = JSON.stringify(buildModelMessages(pastCtx, "Salut"));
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
    assert.equal(
      (await post(conversationId, { memoryId: 999999 }, "/transfer")).status,
      409,
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});
