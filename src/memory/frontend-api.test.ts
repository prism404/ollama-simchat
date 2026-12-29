import assert from "node:assert/strict";
import { test } from "node:test";
import { api, request } from "../../web/src/api.ts";

test("client HTTP : UTF-8, erreurs JSON et réponse non JSON lisible", async (t) => {
  const mocked = t.mock.method(
    globalThis,
    "fetch",
    async (_path: string, _init?: RequestInit) =>
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
  );
  assert.deepEqual(await request("/test", { message: "Été" }), { ok: true });
  const init = mocked.mock.calls[0].arguments[1];
  assert.equal(
    new Headers(init?.headers).get("Content-Type"),
    "application/json; charset=utf-8",
  );
  assert.equal(init?.body, JSON.stringify({ message: "Été" }));
  mocked.mock.mockImplementation(
    async () =>
      new Response(JSON.stringify({ error: "Source invalide." }), {
        status: 409,
      }),
  );
  await assert.rejects(api("/test"), /Source invalide/);
  mocked.mock.mockImplementation(
    async () => new Response("<html>Erreur</html>", { status: 502 }),
  );
  await assert.rejects(api("/test"), /HTTP 502/);
  mocked.mock.mockImplementation(
    async () => new Response("<html>Erreur</html>", { status: 200 }),
  );
  await assert.rejects(api("/test"), /Réponse inattendue/);
});
