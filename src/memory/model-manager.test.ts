import assert from "node:assert/strict";
import { test } from "node:test";
import { managedChat } from "../ollama/model-manager.ts";

const request = (model: string) => ({
  method: "POST",
  body: JSON.stringify({ model }),
});

test("une recherche expirée dans la file ne bloque pas son appelant et ne dépasse pas le flux actif", async () => {
  const calls: string[] = [];
  const fake: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/api/ps")) return Response.json({ models: [] });
    const model = JSON.parse(String(init?.body)).model;
    calls.push(model);
    if (model === "first")
      return new Response(new ReadableStream({ start() {} }));
    return Response.json({ done: true });
  };
  const first = await managedChat("first", request("first"), fake);
  const abort = new AbortController();
  const expiry = managedChat(
    "embed",
    { ...request("embed"), signal: abort.signal },
    fake,
    "embed",
  );
  const next = managedChat("next", request("next"), fake);
  abort.abort(new Error("délai"));
  await assert.rejects(expiry, /délai/);
  assert.deepEqual(calls, ["first"]);
  await first.body!.cancel();
  await (await next).json();
  assert.deepEqual(calls, ["first", "next"]);
});

test("embeddings : utilise /api/embed sans décharger le modèle de dialogue", async () => {
  const calls: string[] = [];
  const fake: typeof fetch = async (input) => {
    calls.push(String(input));
    return Response.json({ embeddings: [[1, 0]] });
  };
  await (await managedChat("bge-m3", request("bge-m3"), fake, "embed")).json();
  assert.equal(calls.length, 1);
  assert.ok(calls[0].endsWith("/api/embed"));
});

test("modèle unique : libère les autres modèles, conserve le cache du modèle choisi", async () => {
  const loaded = new Set(["mistral:latest", "nemo:12b", "qwen:9b"]);
  const unloaded: string[] = [];
  const fake: typeof fetch = async (input, init) => {
    const url = String(input);
    if (url.endsWith("/api/ps"))
      return Response.json({ models: [...loaded].map((name) => ({ name })) });
    const body = JSON.parse(String(init?.body));
    if (url.endsWith("/api/generate")) {
      assert.equal(body.keep_alive, 0);
      assert.equal(body.prompt, undefined);
      unloaded.push(body.model);
      loaded.delete(body.model);
      return Response.json({ done: true, done_reason: "unload" });
    }
    assert.ok(url.endsWith("/api/chat"));
    assert.deepEqual([...loaded], ["mistral:latest"]);
    return Response.json({ done: true });
  };
  await (await managedChat("mistral", request("mistral"), fake)).json();
  await (await managedChat("mistral", request("mistral"), fake)).json();
  assert.deepEqual(unloaded, ["nemo:12b", "qwen:9b"]);
});

test("contexte chaud : ne réduit pas la fenêtre déjà chargée et peut l’étendre", async () => {
  const windows: number[] = [];
  const fake: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/api/ps"))
      return Response.json({
        models: [{ name: "nemotron-3-nano:4b", context_length: 12288 }],
      });
    windows.push(JSON.parse(String(init?.body)).options.num_ctx);
    return Response.json({ done: true });
  };
  for (const num_ctx of [8192, 16384]) {
    await (
      await managedChat(
        "nemotron-3-nano:4b",
        { method: "POST", body: JSON.stringify({ options: { num_ctx } }) },
        fake,
      )
    ).json();
  }
  assert.deepEqual(windows, [12288, 16384]);
});

test("modèle unique : attend la fin ou l'annulation du flux avant de changer", async () => {
  const calls: string[] = [];
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const fake: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/api/ps")) return Response.json({ models: [] });
    const { model } = JSON.parse(String(init?.body));
    calls.push(model);
    if (model === "first")
      return new Response(
        new ReadableStream({
          start(c) {
            controller = c;
          },
        }),
      );
    return Response.json({ done: true });
  };
  const first = await managedChat("first", request("first"), fake);
  const second = managedChat("second", request("second"), fake);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ["first"]);
  controller.enqueue(new TextEncoder().encode("first body"));
  controller.close();
  assert.equal(await first.text(), "first body");
  await (await second).json();
  assert.deepEqual(calls, ["first", "second"]);
  const cancelled = await managedChat("first", request("first"), fake);
  await cancelled.body!.cancel();
  await (await managedChat("second", request("second"), fake)).json();
  assert.deepEqual(calls, ["first", "second", "first", "second"]);
});

test("modèle unique : une libération impossible bloque la génération et permet une nouvelle tentative", async () => {
  let blocked = true;
  let chats = 0;
  const fake: typeof fetch = async (input) => {
    if (String(input).endsWith("/api/ps"))
      return Response.json({ models: blocked ? [{ name: "other:9b" }] : [] });
    if (String(input).endsWith("/api/generate"))
      return new Response("failure", { status: 503 });
    chats++;
    return Response.json({ done: true });
  };
  await assert.rejects(
    () => managedChat("qwen:9b", request("qwen:9b"), fake),
    /Impossible de libérer/,
  );
  assert.equal(chats, 0);
  blocked = false;
  await (await managedChat("qwen:9b", request("qwen:9b"), fake)).json();
  assert.equal(chats, 1);
});

test("modèle unique : un délai dépassé interrompt le flux et rend la main au modèle suivant", async () => {
  const abort = new AbortController();
  const fake: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/api/ps")) return Response.json({ models: [] });
    const { model } = JSON.parse(String(init?.body));
    if (model === "first")
      return new Response(new ReadableStream({ start() {} }));
    return Response.json({ done: true });
  };
  const response = await managedChat(
    "first",
    { ...request("first"), signal: abort.signal },
    fake,
  );
  const read = response.text();
  abort.abort(new Error("délai dépassé"));
  await assert.rejects(read, /délai dépassé/);
  await (await managedChat("second", request("second"), fake)).json();
});
