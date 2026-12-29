import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const dir = mkdtempSync(join(tmpdir(), "simchat-incremental-"));
process.env.CHARACTER_CHAT_DB = join(dir, "db.sqlite");
process.env.SIMCHAT_EMBEDDINGS = "0";
let calls = 0;
let hold = false;
let started: (() => void) | undefined;
const mock = createServer(async (req, res) => {
  if (req.url === "/api/ps") return res.end(JSON.stringify({ models: [] }));
  if (req.url !== "/api/chat") return res.writeHead(404).end();
  for await (const _ of req) {
    /* consume */
  }
  calls++;
  started?.();
  if (!hold)
    res.end(
      JSON.stringify({ done: true, message: { content: '{"memories":[]}' } }),
    );
});
await new Promise<void>((r) => mock.listen(0, "127.0.0.1", r));
process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${(mock.address() as AddressInfo).port}`;
for (const script of ["init", "seed-demo"])
  execFileSync(process.execPath, [`src/db/${script}.ts`], { env: process.env });
const { openDatabase } = await import("../db/connection.ts");
const {
  loadMemoryExtractionContext,
  saveMemoryProposals,
  memoryAnalysisStatus,
  reviewMemory,
  listConversationMemories,
} = await import("./memory-repository.ts");
const { analyzeNewMemories, createMaintenance } =
  await import("./maintenance.ts");
const { loadConversationContext } = await import("../db/chat-repository.ts");
const { loadRelevantMemories } = await import("./memory-retrieval.ts");
const db = openDatabase();
const insert = (n: number, content: string, supersedes: number | null = null) =>
  Number(
    db
      .prepare(
        "INSERT INTO messages(conversation_id,sequence_number,sender_type,content,supersedes_message_id) VALUES(1,?,'narrator',?,?)",
      )
      .run(n, content, supersedes).lastInsertRowid,
  );
after(async () => {
  mock.closeAllConnections();
  await new Promise<void>((r) => mock.close(() => r()));
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

test("extraction : les messages anciens sont analysés une seule fois, même sans souvenir", async () => {
  for (let n = 1; n <= 25; n++) insert(n, `Message ${n}`);
  assert.equal(memoryAnalysisStatus(1).remaining, 25);
  const first = await analyzeNewMemories(1);
  assert.deepEqual(
    first.result.context.messages.map((m) => m.sequenceNumber),
    Array.from({ length: 20 }, (_, i) => i + 1),
  );
  assert.equal(first.remaining, 5);
  assert.equal((await analyzeNewMemories(1)).remaining, 0);
  const previous = calls;
  await analyzeNewMemories(1);
  assert.equal(calls, previous);
});

test("correction : ancienne source écartée, nouveau message analysable et rollback atomique", () => {
  const id = insert(26, "Le rendez-vous est à Paris.");
  const ctx = loadMemoryExtractionContext(1, 20, true);
  const proposal = {
    memoryType: "fact" as const,
    scope: "story" as const,
    title: "Rendez-vous",
    content: "Le rendez-vous est à Paris.",
    keywords: ["Paris"],
    eventDatetime: null,
    importance: 4,
    emotionalWeight: 0,
    confidence: 1,
    sourceMessageIds: [id],
  };
  const saved = saveMemoryProposals(ctx, { memories: [proposal] });
  reviewMemory(saved.created[0].id, { decision: "accept" });
  const conflicting = insert(27, "Le rendez-vous est à Lyon.");
  const newContext = loadMemoryExtractionContext(1, 20, true);
  const candidate = saveMemoryProposals(newContext, {
    memories: [
      {
        ...proposal,
        content: "Le rendez-vous est à Lyon.",
        sourceMessageIds: [conflicting],
      },
    ],
  }).created[0];
  assert.equal(candidate.possibleConflicts.length, 1);
  insert(28, "Le rendez-vous est à Marseille.", id);
  const before = loadMemoryExtractionContext(1, 20, true);
  insert(29, "Le rendez-vous est à Lille.", before.messages[0].id);
  assert.throws(() => saveMemoryProposals(before, { memories: [] }), /changé/);
  assert.equal(memoryAnalysisStatus(1).remaining, 1);
  assert.deepEqual(
    loadRelevantMemories(loadConversationContext(1), "Paris"),
    [],
  );
  assert.equal(
    listConversationMemories(1).find((m) => m.id === saved.created[0].id)
      ?.staleSources,
    true,
  );
});

test("maintenance : une requête interactive annule l'analyse sans marquer les messages", async () => {
  for (let n = 30; n < 40; n++) insert(n, `Message ${n}`);
  // The pending extraction must be safely cancellable.
  const before = memoryAnalysisStatus(1).remaining;
  hold = true;
  const event = new Promise<void>((r) => {
    started = r;
  });
  const maintenance = createMaintenance(0, 10);
  try {
    await Promise.race([
      event,
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(Error("maintenance non démarrée")),
          2000,
        ).unref(),
      ),
    ]);
    const end = maintenance.beginRequest();
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(memoryAnalysisStatus(1).remaining, before);
    end();
  } finally {
    maintenance.stop();
    started = undefined;
    hold = false;
  }
});
