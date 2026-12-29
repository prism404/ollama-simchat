import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  normalizeRunningModels,
  generationMetrics,
} from "../diagnostics/metrics.ts";
import type { DiagnosticsReport } from "../diagnostics/types.ts";

const directory = mkdtempSync(join(tmpdir(), "simchat-diagnostics-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
process.env.OLLAMA_MODEL = "test:9b";
let fail = false;
let psUnavailable = false;
let lastContextLength: number | undefined;
const finalMetrics = {
  model: "test:9b",
  done: true,
  total_duration: 120_000_000_000,
  load_duration: 1_000_000_000,
  prompt_eval_count: 7125,
  prompt_eval_duration: 102_000_000_000,
  eval_count: 76,
  eval_duration: 10_000_000_000,
};
const mock = createServer(async (req, res) => {
  if (req.url === "/api/version") {
    res.end(JSON.stringify({ version: "0.40.26" }));
  } else if (req.url === "/api/ps") {
    if (psUnavailable) {
      res.writeHead(503).end("SECRET-ERREUR");
      return;
    }
    res.end(
      JSON.stringify({
        models: [
          {
            name: "test:9b",
            size: 7_000_000_000,
            size_vram: 0,
            context_length: 8192,
            secret: "SECRET-PS",
          },
        ],
      }),
    );
  } else if (req.url === "/api/chat") {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (body.stream === true) lastContextLength = body.options?.num_ctx;
    if (fail) {
      res.writeHead(503).end("SECRET-ERREUR");
    } else if (body.stream === false) {
      res.end(
        JSON.stringify({
          ...finalMetrics,
          message: { content: '{"memories":[]}' },
        }),
      );
    } else {
      res.setHeader("Content-Type", "application/x-ndjson");
      res.write(
        JSON.stringify({ message: { content: "SECRET-REPONSE" } }) + "\n",
      );
      res.end(
        JSON.stringify({ ...finalMetrics, message: { content: "" } }) + "\n",
      );
    }
  } else {
    res.writeHead(404).end();
  }
});
await new Promise<void>((resolve) => mock.listen(0, "127.0.0.1", resolve));
process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${(mock.address() as AddressInfo).port}`;
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { createAppServer } = await import("../server.ts");
const { saveCharacter, startStory } =
  await import("../db/character-repository.ts");
const { readDiagnostics, recordDiagnostic, diagnosticPath, historyLimit } =
  await import("../diagnostics/store.ts");
const server = createAppServer();
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(async () => {
  await Promise.all(
    [server, mock].map(
      (s) => new Promise<void>((resolve) => s.close(() => resolve())),
    ),
  );
  rmSync(directory, { recursive: true, force: true });
});
const report = async (): Promise<DiagnosticsReport> => {
  const response = await fetch(root + "/api/diagnostics");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  return response.json();
};
const post = (id: number, endpoint: string, body: unknown) =>
  fetch(`${root}/api/conversations/${id}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

test("diagnostics : mesures Ollama réelles simulées, historique et export sans texte privé", async () => {
  const empty = await report();
  assert.equal(empty.history.length, 0);
  assert.equal(empty.ollama.runningModels[0].gpuPercent, 0);
  const character = saveCharacter({
    name: "SECRET-PERSONNAGE",
    description: "SECRET-FICHE",
    tone: "naturel",
  });
  const { conversationId } = startStory(character.id, {
    title: "SECRET-HISTOIRE",
    personaName: "SECRET-PERSONA",
    location: "SECRET-LIEU",
    scene: "SECRET-SCENE",
    initialContext: "SECRET-CONTEXTE",
  });
  const opening = await post(conversationId, "opening", { model: "test:9b" });
  assert.equal(opening.status, 200);
  assert.equal(await opening.text(), "SECRET-REPONSE");
  const chat = await post(conversationId, "messages", {
    message: "SECRET-MESSAGE",
    model: "test:9b",
  });
  assert.equal(chat.status, 200);
  assert.equal(await chat.text(), "SECRET-REPONSE");
  const memories = await post(conversationId, "memories/propose", {});
  assert.equal(memories.status, 200);
  await memories.json();
  let current = await report();
  for (
    let i = 0;
    i < 10 && current.history.some((item) => item.runningModel === null);
    i++
  ) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    current = await report();
  }
  assert.equal(current.formatVersion, 1);
  assert.deepEqual(
    current.history.map((item) => item.kind),
    ["memory", "chat", "opening"],
  );
  const [memory, dialogue] = current.history;
  assert.equal(memory.firstTextMs, null);
  assert.equal(dialogue.status, "completed");
  assert.ok(dialogue.preparationMs !== undefined);
  assert.ok(
    dialogue.retrieval && dialogue.retrieval.totalMs <= dialogue.preparationMs,
  );
  assert.ok(
    dialogue.firstTextMs !== null &&
      dialogue.firstTextMs >= dialogue.preparationMs,
  );
  assert.ok(
    dialogue.firstTextMs !== null &&
      dialogue.firstTextMs <= dialogue.wallTimeMs,
  );
  assert.equal(dialogue.promptMs, 102000);
  assert.equal(dialogue.generationMs, 10000);
  assert.equal(dialogue.promptTokens, 7125);
  assert.ok(
    dialogue.contextBudget && dialogue.contextBudget.estimatedPromptTokens > 0,
  );
  assert.equal(dialogue.tokensPerSecond, 7.6);
  assert.equal(dialogue.runningModel?.gpuPercent, 0);
  assert.equal(current.ollama.version, "0.40.26");
  assert.equal(current.settings.contextLength, 8192);
  assert.equal(lastContextLength, 8192);
  assert.ok(existsSync(diagnosticPath));
  assert.deepEqual(readDiagnostics().history, current.history);
  assert.ok(!JSON.stringify(current).includes("SECRET-"));
  assert.ok(!JSON.stringify(current).includes("conversationId"));
  assert.equal(
    (await fetch(root + "/api/diagnostics", { method: "POST" })).status,
    405,
  );

  fail = true;
  psUnavailable = true;
  const failed = await post(conversationId, "messages", {
    message: "SECRET-ECHEC",
  });
  assert.equal(failed.status, 502);
  await failed.text();
  const offline = await report();
  assert.equal(offline.history.length, 4);
  assert.equal(offline.history[0].status, "failed");
  assert.equal(offline.history[0].promptMs, null);
  assert.equal(offline.ollama.connected, false);
  assert.ok(!JSON.stringify(offline).includes("SECRET-"));
});

test("Ollama reçoit réellement la fenêtre étendue lorsque le prompt le nécessite", async () => {
  fail = false;
  psUnavailable = false;
  const { generateMessagesStream } = await import("../ollama/client.ts");
  const stream = await generateMessagesStream([
    { role: "user", content: "Narration détaillée. ".repeat(1400) },
  ]);
  await new Response(stream).text();
  assert.equal(lastContextLength, 12288);
});

test("diagnostics : mesures manquantes non inventées et historique borné", () => {
  const models = normalizeRunningModels({
    models: [
      { name: "test:9b", size: 100 },
      { name: "test:12b", size: 100, size_vram: 40 },
      { name: "test:24b", size: 100, size_vram: 100 },
    ],
  });
  assert.deepEqual(
    models.map((m) => m.gpuPercent),
    [null, 40, 100],
  );
  const metric = generationMetrics("chat", "test:9b", "incomplete", 100, null, {
    eval_count: 10,
    eval_duration: 0,
    message: "SECRET-CHUNK",
  });
  assert.equal(metric.tokensPerSecond, null);
  assert.equal(metric.promptTokens, null);
  assert.ok(!JSON.stringify(metric).includes("SECRET-"));
  for (let i = 0; i <= historyLimit; i++) {
    assert.notEqual(recordDiagnostic({ ...metric, wallTimeMs: i }), null);
  }
  const history = readDiagnostics().history;
  assert.equal(history.length, historyLimit);
  assert.equal(history[0].wallTimeMs, historyLimit);
  assert.equal(history.at(-1)?.wallTimeMs, 1);
});
