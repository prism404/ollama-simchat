import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";
const directory = mkdtempSync(join(tmpdir(), "soulframe-phone-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { saveCharacter, startStory } =
  await import("../db/character-repository.ts");
const { saveCharacterMessage, loadConversationContext } =
  await import("../db/chat-repository.ts");
const { saveSecondaryActor, buildSecondaryTurn } =
  await import("../db/secondary-cast.ts");
const { buildModelMessages } = await import("../chat/prompt-builder.ts");
const { createFlashback } = await import("../db/flashback-repository.ts");
const { createAppServer } = await import("../server.ts");
const { listConversationMessagePage } = await import("../db/web-repository.ts");
const { loadMemoryExtractionContext } = await import("./memory-repository.ts");
const ch = saveCharacter({ name: "Milo" });
const id = startStory(ch.id, {
  title: "Présent",
  personaName: "Nora",
  scene: "Studio",
  storyTime: "2026-10-12T18:43",
}).conversationId;
saveCharacterMessage(id, ch.id, "Bonjour");
const a = saveSecondaryActor(id, {
  name: "Sacha",
  privateKnowledge: "SACHA_PRIVÉ",
  present: false,
}).actors[0];
const b = saveSecondaryActor(id, {
  name: "Iris",
  privateKnowledge: "IRIS_PRIVÉ",
  present: true,
}).actors.find((x) => x.name === "Iris")!;
let captured = "",
  calls = 0,
  complete = true,
  delay = 0;
const server = createAppServer(undefined, async (messages) => {
  calls++;
  captured = JSON.stringify(messages);
  return new ReadableStream({
    async start(c) {
      if (delay) await new Promise((r) => setTimeout(r, delay));
      c.enqueue(
        new TextEncoder().encode(
          JSON.stringify({
            message: { content: "Réponse privée" },
            done: complete,
          }) + "\n",
        ),
      );
      c.close();
    },
  });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/conversations`;
const post = (conversation: number, action: string, body: unknown) =>
  fetch(`${base}/${conversation}/phone/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const get = (conversation: number, key?: string) =>
  fetch(
    `${base}/${conversation}/phone${key ? `?contact=${encodeURIComponent(key)}` : ""}`,
  );
after(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  rmSync(directory, { recursive: true, force: true });
});
test("SMS privés : destinataire absent, répertoire, lecture, trace et séparation du contexte", async () => {
  const contacts = await (await get(id)).json();
  assert.equal(contacts.contacts.length, 3);
  assert.equal(calls, 0);
  const key = `secondary:${a.id}`,
    other = `secondary:${b.id}`;
  const response = await post(id, "send", {
    contactKey: key,
    message: "SECRET SMS SACHA",
  });
  assert.equal(response.status, 200, await response.clone().text());
  const data = await response.json();
  assert.equal(calls, 1);
  assert.match(captured, /SACHA_PRIVÉ/);
  assert.doesNotMatch(captured, /IRIS_PRIVÉ/);
  assert.equal(data.exchanges[0].narrativeTime, "2026-10-12T18:43");
  assert.equal(
    data.contacts.find((x: { key: string }) => x.key === key).unread,
    1,
  );
  assert.equal((await (await get(id, other)).json()).exchanges.length, 0);
  const trace = listConversationMessagePage(id).messages.at(-1)!;
  assert.equal(trace.phoneContactKey, key);
  assert.ok(!trace.content.includes("SECRET"));
  const main = JSON.stringify(
    buildModelMessages(loadConversationContext(id), "Salut"),
  );
  assert.doesNotMatch(main, /SECRET SMS SACHA/);
  const iris = JSON.stringify(
    buildSecondaryTurn(id, b.id, "Salut", { main: "Milo", persona: "Nora" })
      .messages,
  );
  assert.doesNotMatch(iris, /SECRET SMS SACHA/);
  saveSecondaryActor(id, { id: a.id, present: true });
  const sacha = JSON.stringify(
    buildSecondaryTurn(id, a.id, "Salut", { main: "Milo", persona: "Nora" })
      .messages,
  );
  assert.match(sacha, /SECRET SMS SACHA/);
  assert.doesNotMatch(
    JSON.stringify(loadMemoryExtractionContext(id)),
    /SECRET SMS SACHA/,
  );
  const read = await (await post(id, "read", { contactKey: key })).json();
  assert.equal(
    read.contacts.find((x: { key: string }) => x.key === key).unread,
    0,
  );
  const mainKey = `main:${ch.id}`;
  assert.equal(
    (
      await post(id, "send", {
        contactKey: mainKey,
        message: "SECRET SMS MILO",
      })
    ).status,
    200,
  );
  assert.doesNotMatch(captured, /SECRET SMS SACHA|IRIS_PRIVÉ/);
  assert.match(
    JSON.stringify(buildModelMessages(loadConversationContext(id), "Salut")),
    /SECRET SMS MILO/,
  );
  assert.doesNotMatch(
    JSON.stringify(
      buildSecondaryTurn(id, b.id, "Salut", { main: "Milo", persona: "Nora" })
        .messages,
    ),
    /SECRET SMS MILO/,
  );
  const flash = createFlashback(id, {
    title: "Passé",
    startsAt: "2020-05-01T10:00",
    location: "Campus",
    scene: "Concert",
    relationship: "Inconnus",
  });
  assert.equal(
    (await (await get(flash.conversationId)).json()).contacts.length,
    1,
  );
  assert.equal((await get(flash.conversationId, key)).status, 404);
  assert.equal(
    (await (await get(flash.conversationId, mainKey)).json()).exchanges.length,
    0,
  );
});
test("SMS : réponse incomplète et concurrence sans écriture partielle", async () => {
  const key = `secondary:${a.id}`,
    before = listConversationMessagePage(id).messages.length;
  complete = false;
  assert.equal(
    (await post(id, "send", { contactKey: key, message: "Échec" })).status,
    502,
  );
  assert.equal(listConversationMessagePage(id).messages.length, before);
  complete = true;
  delay = 150;
  const first = post(id, "send", { contactKey: key, message: "Unique" });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(
    (await post(id, "send", { contactKey: key, message: "Doublon" })).status,
    409,
  );
  assert.equal((await first).status, 200);
  delay = 0;
  assert.equal(listConversationMessagePage(id).messages.length, before + 1);
});
