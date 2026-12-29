import assert from "node:assert/strict";
import { after, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";
const directory = mkdtempSync(join(tmpdir(), "simchat-cast-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { saveCharacter, startStory } =
  await import("../db/character-repository.ts");
const { saveCharacterMessage, savePersonaMessage, loadConversationContext } =
  await import("../db/chat-repository.ts");
const { saveSecondaryActor, buildSecondaryTurn, getSecondaryCast } =
  await import("../db/secondary-cast.ts");
const { buildModelMessages } = await import("../chat/prompt-builder.ts");
const { listConversationMessagePage } = await import("../db/web-repository.ts");
const { loadMemoryExtractionContext } = await import("./memory-repository.ts");
const { createAppServer } = await import("../server.ts");
const { updateAutonomy } = await import("../db/autonomy-repository.ts");
const character = saveCharacter({ name: "Heeju" });
const story = () =>
  startStory(character.id, {
    title: "Test",
    personaName: "Rina",
    scene: "Café",
  }).conversationId;
const names = { main: "Heeju", persona: "Rina" };
let done = true,
  captured = "";
const server = createAppServer(undefined, async (messages) => {
  captured = JSON.stringify(messages);
  return new ReadableStream({
    start(c) {
      c.enqueue(
        new TextEncoder().encode(
          JSON.stringify({
            message: {
              content: '"Bonjour." (pensée NPC cachée) **SMS NPC caché**',
            },
            done,
          }) + "\n",
        ),
      );
      c.close();
    },
  });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/conversations`;
const post = (id: number, route: string, body: unknown) =>
  fetch(`${root}/${id}/${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
after(async () => {
  await new Promise<void>((r) => server.close(() => r()));
  rmSync(directory, { recursive: true, force: true });
});
test("secondaires : connaissance individuelle, présence et isolation entre histoires", () => {
  const a = story(),
    b = story();
  const ctx = loadConversationContext(a);
  saveCharacterMessage(a, character.id, "ANCIEN SECRET");
  const actor = saveSecondaryActor(a, {
    name: "Mina",
    publicRole: "Collègue",
    personality: "SECRET PERSONNALITÉ",
    privateKnowledge: "SECRET MINA",
    mainKnowledge: "FAIT CONNU",
    present: true,
  }).actors[0];
  saveSecondaryActor(a, {
    name: "Jin",
    privateKnowledge: "SECRET JIN",
    present: true,
  });
  savePersonaMessage(
    a,
    ctx.persona.id,
    '"Bonjour" (PENSÉE PRIVÉE) **SMS PRIVÉ**',
  );
  saveCharacterMessage(a, character.id, '"Salut" (PENSÉE HEEJU) **SMS HEEJU**');
  const npc = JSON.stringify(
    buildSecondaryTurn(a, actor.id, '"Tu viens ?" (NOUVELLE PENSÉE)', names)
      .messages,
  );
  for (const s of [
    "ANCIEN SECRET",
    "SECRET JIN",
    "PENSÉE PRIVÉE",
    "SMS PRIVÉ",
    "PENSÉE HEEJU",
    "SMS HEEJU",
    "NOUVELLE PENSÉE",
    "FAIT CONNU",
  ])
    assert.ok(!npc.includes(s), s);
  for (const s of [
    "SECRET MINA",
    "SECRET PERSONNALITÉ",
    "Bonjour",
    "Salut",
    "Tu viens ?",
  ])
    assert.ok(npc.includes(s), s);
  const main = JSON.stringify(
    buildModelMessages(loadConversationContext(a), "Salut"),
  );
  assert.ok(main.includes("FAIT CONNU"));
  assert.ok(!main.includes("SECRET MINA"));
  assert.ok(!main.includes("SECRET PERSONNALITÉ"));
  assert.equal(getSecondaryCast(b).actors.length, 0);
  assert.throws(() => buildSecondaryTurn(b, actor.id, "", names));
  assert.throws(() => buildSecondaryTurn(a, actor.id, "**SMS**", names), /SMS/);
  saveSecondaryActor(a, { id: actor.id, present: false });
  assert.throws(() => buildSecondaryTurn(a, actor.id, "", names));
  saveCharacterMessage(a, character.id, "ABSENCE SECRET");
  saveSecondaryActor(a, { id: actor.id, present: true });
  const returned = JSON.stringify(
    buildSecondaryTurn(a, actor.id, "", names).messages,
  );
  assert.ok(returned.includes("Bonjour"));
  assert.ok(!returned.includes("ABSENCE SECRET"));
});
test("saut temporel : fermeture des présences et conservation des échanges entendus", () => {
  const a = story();
  saveCharacterMessage(a, character.id, "Début");
  const actor = saveSecondaryActor(a, { name: "Mina", present: true })
    .actors[0];
  saveCharacterMessage(a, character.id, "VU AVANT");
  updateAutonomy(a, {
    action: "settings",
    level: "balanced",
    storyTime: "2026-10-31T23:00",
  });
  updateAutonomy(a, {
    action: "timeskip",
    expectedTime: "2026-10-31T23:00",
    minutes: 60,
    note: "",
    acknowledgedIds: [],
  });
  assert.equal(getSecondaryCast(a).actors[0].presentSince, null);
  saveCharacterMessage(a, character.id, "NON VU");
  saveSecondaryActor(a, { id: actor.id, present: true });
  const prompt = JSON.stringify(
    buildSecondaryTurn(a, actor.id, "", names).messages,
  );
  assert.ok(prompt.includes("VU AVANT"));
  assert.ok(!prompt.includes("NON VU"));
});
test("intervention HTTP : auteur distinct, un appel, sauvegarde atomique et aucun texte privé", async () => {
  const a = story();
  saveCharacterMessage(a, character.id, "Début");
  const actor = saveSecondaryActor(a, {
    name: "Mina",
    privateKnowledge: "SECRET",
    present: true,
  }).actors[0];
  let r = await post(a, "secondary-turn", {
    actorId: actor.id,
    message: '"Salut" (privé)',
  });
  assert.equal(r.status, 200);
  await r.text();
  assert.ok(captured.includes("SECRET"));
  assert.ok(!captured.includes("(privé)"));
  const page = listConversationMessagePage(a);
  assert.equal(page.messages.length, 3);
  assert.equal(page.messages[2].authorName, "Mina");
  assert.equal(page.messages[2].content, '"Bonjour."');
  assert.equal(
    loadMemoryExtractionContext(a).messages[2].secondaryAuthor,
    "Mina",
  );
  const main = JSON.stringify(
    buildModelMessages(loadConversationContext(a), "Salut"),
  );
  assert.ok(main.includes("Intervention publique de Mina"));
  assert.ok(!main.includes("pensée NPC cachée"));
  done = false;
  r = await post(a, "secondary-turn", {
    actorId: actor.id,
    message: "Ne pas enregistrer",
  });
  await r.text();
  assert.equal(listConversationMessagePage(a).messages.length, 3);
  done = true;
  r = await post(a, "secondary-turn", { actorId: 9999, message: "" });
  assert.equal(r.status, 409);
});
