import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

let mode: "normal" | "truncated" | "length" | "error" = "normal";
const requests: Record<string, unknown>[] = [];
const mock = createServer(async (req, res) => {
  if (req.url === "/v1/models") {
    res.end(
      JSON.stringify({
        data: [
          { id: "nvidia/nemotron-test" },
          { id: "same:9b" },
          { id: "same:9b" },
          null,
          { id: "bad name" },
        ],
      }),
    );
    return;
  }
  if (req.url === "/api/tags") {
    res.end(JSON.stringify({ models: [{ name: "same:9b" }] }));
    return;
  }
  if (req.url === "/api/ps") {
    res.end(JSON.stringify({ models: [] }));
    return;
  }
  if (req.url === "/api/chat") {
    res.end(
      JSON.stringify({
        model: "same:9b",
        message: { content: "Ollama" },
        done: true,
      }) + "\n",
    );
    return;
  }
  if (req.url !== "/v1/chat/completions") {
    res.writeHead(404).end();
    return;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  requests.push(body);
  if (mode === "error") {
    res.writeHead(503).end("private error");
    return;
  }
  if (!body.stream) {
    res.end(
      JSON.stringify({
        choices: [
          {
            message: { content: '{"memories":[]}' },
            finish_reason: mode === "length" ? "length" : "stop",
          },
        ],
        usage: { prompt_tokens: 123, completion_tokens: 10 },
      }),
    );
    return;
  }
  res.setHeader("Content-Type", "text/event-stream");
  res.write(
    'data: {"choices":[{"delta":{"reasoning_content":"private thinking"}}]}\r\n\r\n',
  );
  res.write('data: {"choices":[{"delta":{"content":"Bon');
  res.write('jour à toi."}}]}\n\n');
  if (mode === "truncated") {
    res.end();
    return;
  }
  res.write(
    `data: {"choices":[{"delta":{},"finish_reason":"${mode === "length" ? "length" : "stop"}"}]}\n\n`,
  );
  res.end(
    'data: {"choices":[],"usage":{"prompt_tokens":123,"completion_tokens":10}}\n\ndata: [DONE]\n\n',
  );
});
await new Promise<void>((resolve) => mock.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${(mock.address() as AddressInfo).port}`;
process.env.SIMCHAT_LOCAL_API_URL = url + "/v1";
process.env.OLLAMA_BASE_URL = url;
const directory = mkdtempSync(join(tmpdir(), "simchat-provider-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { checkModelProviders, generateMessagesStream, generateStructuredReply } =
  await import("../ollama/client.ts");
const { createAppServer } = await import("../server.ts");
const { saveCharacter, startStory } =
  await import("../db/character-repository.ts");
const app = createAppServer();
await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
const root = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
after(async () => {
  app.closeAllConnections();
  await new Promise<void>((resolve) => app.close(() => resolve()));
  mock.closeAllConnections();
  await new Promise<void>((resolve) => mock.close(() => resolve()));
  rmSync(directory, { recursive: true, force: true });
});
const messages = [{ role: "user" as const, content: "Bonjour" }];
const model = "local/nvidia/nemotron-test";
async function chunks(stream: ReadableStream<Uint8Array>) {
  return (await new Response(stream).text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}
test("catalogue commun isolé par moteur, noms invalides et doublons filtrés", async () => {
  const health = await checkModelProviders();
  assert.equal(health.connected, true);
  assert.deepEqual(health.ollama.models, ["same:9b"]);
  assert.deepEqual(health.local.models, [model, "local/same:9b"]);
});
test("API réelle de Simchat : catalogue, ouverture locale, historique et analyse mémoire", async () => {
  const health = await (await fetch(root + "/api/health")).json();
  assert.ok(health.local.models.includes(model));
  const character = saveCharacter({ name: "Test local" });
  const { conversationId: id } = startStory(character.id, {
    title: "Une scène",
    personaName: "Rina",
    scene: "Rencontre",
  });
  const post = (path: string, body: unknown) =>
    fetch(root + `/api/conversations/${id}/` + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const opening = await post("opening", { model });
  assert.equal(opening.status, 200);
  assert.equal(await opening.text(), "Bonjour à toi.");
  const history = await (
    await fetch(root + `/api/conversations/${id}/messages`)
  ).json();
  assert.equal(history.messages[0].content, "Bonjour à toi.");
  assert.equal(
    (await post("memories/propose", { model: "invalid model" })).status,
    400,
  );
  const result = await post("memories/propose", { model });
  assert.ok(result.ok, await result.clone().text());
  assert.equal((await result.json()).createdCount, 0);
  assert.equal(requests.at(-1)?.model, "nvidia/nemotron-test");
});
test("stream SSE fragmenté adapté au chat, raisonnement masqué, compteurs, Ollama conservé", async () => {
  const result = await chunks(await generateMessagesStream(messages, model));
  assert.equal(
    result.map((c) => c.message?.content ?? "").join(""),
    "Bonjour à toi.",
  );
  assert.equal(result.at(-1).done, true);
  assert.equal(result.at(-1).eval_count, 10);
  assert.equal(result.at(-1).model, model);
  assert.equal(requests.at(-1)?.model, "nvidia/nemotron-test");
  assert.equal(requests.at(-1)?.max_tokens, 100);
  assert.equal(
    (await chunks(await generateMessagesStream(messages, "same:9b")))[0].message
      .content,
    "Ollama",
  );
});
test("souvenirs et synthèses : schéma JSON transmis, limite et erreur non validées", async () => {
  const jsonSchema = {
    type: "object",
    properties: { memories: { type: "array" } },
    required: ["memories"],
  };
  const result = await generateStructuredReply({ messages, model, jsonSchema });
  assert.equal(result.done, true);
  assert.deepEqual(JSON.parse(result.content), { memories: [] });
  assert.deepEqual(
    (requests.at(-1)?.response_format as { json_schema: { schema: unknown } })
      .json_schema.schema,
    jsonSchema,
  );
  mode = "length";
  assert.equal(
    (await generateStructuredReply({ messages, model, jsonSchema })).done,
    false,
  );
  assert.equal(
    (await chunks(await generateMessagesStream(messages, model))).at(-1)
      .done_reason,
    "length",
  );
  mode = "truncated";
  assert.ok(
    !(await chunks(await generateMessagesStream(messages, model))).some(
      (c) => c.done,
    ),
  );
  mode = "error";
  await assert.rejects(generateMessagesStream(messages, model), /HTTP 503/);
  mode = "normal";
  assert.equal(
    (await chunks(await generateMessagesStream(messages, model))).at(-1).done,
    true,
  );
});
