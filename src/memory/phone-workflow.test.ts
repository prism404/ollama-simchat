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
const { saveCharacterMessage, savePersonaMessage, loadConversationContext } =
  await import("../db/chat-repository.ts");
const { saveSecondaryActor, buildSecondaryTurn } =
  await import("../db/secondary-cast.ts");
const { buildModelMessages } = await import("../chat/prompt-builder.ts");
const { createFlashback } = await import("../db/flashback-repository.ts");
const { createAppServer } = await import("../server.ts");
const { updateAutonomy } = await import("../db/autonomy-repository.ts");
const { listConversationMessagePage } = await import("../db/web-repository.ts");
const { loadMemoryExtractionContext } = await import("./memory-repository.ts");
const { readDiagnostics } = await import("../diagnostics/store.ts");
const { estimateMessagesTokens } = await import("../chat/context-budget.ts");
const { buildPhoneMessages, sharedCharacterPrefix } =
  await import("../chat/phone-prompt.ts");
const { buildBudgetedMessages } = await import("../chat/prompt-builder.ts");
const { getAutonomy } = await import("../db/autonomy-repository.ts");
const { acceptedPhoneMeeting } = await import("../chat/phone-continuity.ts");
const { savePhoneExchange } = await import("../db/phone-repository.ts");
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
  delay = 0,
  answer = "Réponse privée";
const server = createAppServer(undefined, async (messages) => {
  calls++;
  captured = JSON.stringify(messages);
  return new ReadableStream({
    async start(c) {
      if (delay) await new Promise((r) => setTimeout(r, delay));
      c.enqueue(
        new TextEncoder().encode(
          JSON.stringify({
            message: { content: answer },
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
test("SMS principal : fiche longue, contexte compact, canal privé et dernier SMS intact", async () => {
  const long = "Description très détaillée. ".repeat(280);
  const character = saveCharacter({
    name: "Alex",
    description: long,
    appearance: long,
    personality: "Observateur",
    tone: "DIRECT",
    boundaries: "LIMITE INTACTE",
    examples: [
      {
        situation: long.slice(0, 1800),
        user: "Bonjour",
        reply: "EXEMPLE_ORAL",
      },
    ],
  });
  const story = startStory(character.id, {
    title: "Longue histoire",
    personaName: "Sam",
    personaDescription: long,
    relationship: "Collègues",
    initialContext: long,
    scene: "SCENE_PRIVEE",
  }).conversationId;
  saveCharacterMessage(story, character.id, "Dialogue public");
  const key = `main:${character.id}`;
  const message = "Salut, tu es libre ?";
  const response = await post(story, "send", { contactKey: key, message });
  assert.equal(response.status, 200, await response.clone().text());
  const prompt = JSON.parse(captured);
  assert.equal(prompt.at(-1).content, message);
  assert.ok(estimateMessagesTokens(prompt) < 4000);
  assert.match(captured, /Observateur/);
  assert.match(captured, /DIRECT/);
  assert.match(captured, /LIMITE INTACTE/);
  assert.doesNotMatch(captured, /EXEMPLE_ORAL|SCENE_PRIVEE/);
  assert.match(captured, /Dialogue public/);
  assert.equal(readDiagnostics().history[0].kind, "phone");
  assert.ok(readDiagnostics().history[0].contextBudget?.estimatedPromptTokens);
  assert.equal(loadConversationContext(story).persona.description, long.trim());
  const ctx = loadConversationContext(story);
  const prefix = sharedCharacterPrefix(ctx);
  assert.ok(prompt[0].content.startsWith(prefix + "\n\n"));
  const dialogue = buildBudgetedMessages(ctx, "Bonjour");
  assert.ok(dialogue.messages[0].content.startsWith(prefix + "\n\n"));
  assert.ok(dialogue.stats.estimatedPromptTokens < 6000);
});

test("SMS rendez-vous : engagement privé, arrivée prématurée corrigée, horloge stable et agenda isolé", async () => {
  const story = startStory(ch.id, {
    title: "Rendez-vous",
    personaName: "Nora",
    storyTime: "2026-10-12T11:45",
  }).conversationId;
  const key = `main:${ch.id}`;
  const send = async (message: string) => {
    const r = await post(story, "send", { contactKey: key, message });
    assert.equal(r.status, 200, await r.clone().text());
    return r.json();
  };
  answer = "Oui, je te rejoins.";
  await send("On se retrouve au café ?");
  assert.equal(getAutonomy(story).threads.length, 1);
  assert.equal(getAutonomy(story).threads[0].status, "announced");
  assert.equal(getAutonomy(story).threads[0].due, null);
  answer = "Bien sûr, j'y suis.";
  const next = await send("OK, je t'attends !");
  assert.equal(
    next.exchanges.at(-1).incoming,
    "Je te rejoins, je te préviens quand j'arrive.",
  );
  assert.equal(getAutonomy(story).storyTime, "2026-10-12T11:45");
  assert.equal(getAutonomy(story).threads.length, 1);
  assert.match(
    buildModelMessages(loadConversationContext(story), "Salut")[0].content,
    /Rendez-vous au café/,
  );
  assert.doesNotMatch(
    buildModelMessages(loadConversationContext(id), "Salut")[0].content,
    /Rendez-vous au café/,
  );
  answer = "Réponse privée";
});

test("rendez-vous SMS : échéance explicite seulement, aucune arrivée ou acceptation supposée", () => {
  assert.equal(
    acceptedPhoneMeeting(
      "On se retrouve au café ?",
      "Oui, j'arrive dans 10 minutes.",
      "2026-10-12T11:45",
    )?.due,
    "2026-10-12T11:55",
  );
  assert.equal(
    acceptedPhoneMeeting(
      "On se retrouve au café ?",
      "Oui, j'arrive dans 10 minutes.",
    )?.due,
    null,
  );
  assert.equal(
    acceptedPhoneMeeting(
      "On se retrouve au café ?",
      "Oui, mais pas maintenant.",
    ),
    null,
  );
  assert.equal(
    acceptedPhoneMeeting("On se retrouve au café ?", "Tu es sûre ?"),
    null,
  );
});

test("retour de SMS vers la scène : arrivée observée, confidentialité, clôture au bon lieu", async () => {
  const story = startStory(ch.id, {
    title: "Retrouvailles",
    personaName: "Nora",
    storyTime: "2026-10-12T11:45",
  }).conversationId;
  const key = `main:${ch.id}`;
  const persona = loadConversationContext(story).persona.id;
  savePersonaMessage(story, persona, "*Je pars du bureau sans Milo.*");
  savePersonaMessage(
    story,
    persona,
    "*SECRET_HORS_CHAMP* (SECRET_PENSEE) **[à: Iris] SECRET_AUTRUI**",
  );
  answer = "Oui, je te rejoins.";
  const response = await post(story, "send", {
    contactKey: key,
    message: "On se retrouve au shop de ramen ?",
  });
  assert.equal(response.status, 200, await response.clone().text());
  assert.match(captured, /vous êtes séparés/);
  assert.doesNotMatch(
    captured,
    /SECRET_HORS_CHAMP|SECRET_PENSEE|SECRET_AUTRUI/,
  );
  const action =
    "*On s'est finalement rejoint au ramen shop, comme je ne voulais pas que les collègues nous voient ensemble. Je vois alors Milo arriver au ramen shop*";
  const prompt = buildModelMessages(loadConversationContext(story), action);
  assert.equal(prompt.filter((m) => m.role === "system").length, 1);
  assert.doesNotMatch(JSON.stringify(prompt), /Échange SMS privé/);
  assert.match(
    prompt[0].content,
    /Milo vient d'arriver au ramen shop ; Nora était déjà sur place/,
  );
  assert.match(prompt[0].content, /Persona = Nora, Toi = Milo/);
  assert.doesNotMatch(prompt[0].content, /le persona a rejoint le personnage/);
  assert.match(prompt.at(-1)?.content ?? "", /arriver au ramen shop/);
  assert.doesNotMatch(prompt.at(-1)?.content ?? "", /collègues/);
  for (const text of [
    "*Je suis installée au comptoir, devant nos deux bols, lorsque Milo arrive*",
    "*Je fais signe à Milo lorsqu'il entre*",
    "*J'attends au comptoir quand Milo arrive*",
  ]) {
    const messages = buildModelMessages(loadConversationContext(story), text);
    assert.match(
      messages[0].content,
      /Milo vient d'arriver ; Nora était déjà sur place/,
    );
  }
  const waiting = buildModelMessages(
    loadConversationContext(story),
    "*Je suis installée au comptoir, devant nos deux bols, lorsque Milo arrive*",
  );
  assert.match(
    waiting.at(-1)?.content ?? "",
    /Nora est installée au comptoir, devant nos deux bols/,
  );
  for (const text of [
    "(Je vois Milo arriver au ramen shop)",
    "**Je vois Milo arriver au ramen shop**",
    "*Je vois Milo arriver demain au ramen shop*",
    "*Je vois Iris arriver au ramen shop*",
    "*Je suis installée au comptoir quand Milo arrive demain*",
    '"Je vois Milo arriver au ramen shop"',
  ]) {
    assert.match(
      buildModelMessages(loadConversationContext(story), text)[0].content,
      /vous êtes séparés/,
    );
  }
  savePersonaMessage(story, persona, action);
  assert.equal(getAutonomy(story).threads.length, 0);
  assert.equal(getAutonomy(story).storyTime, "2026-10-12T11:45");
  assert.match(
    buildModelMessages(loadConversationContext(story), "Bonjour")[0].content,
    /vous êtes ensemble/,
  );
  answer = "Réponse privée";
});

test("archives SMS : rappel ancien ciblé dans les deux canaux et isolation", async () => {
  const story = startStory(ch.id, {
    title: "Archives",
    personaName: "Nora",
  }).conversationId;
  const key = `main:${ch.id}`;
  const actor = saveSecondaryActor(story, { name: "Iris", present: true })
    .actors[0];
  const otherKey = `secondary:${actor.id}`;
  savePhoneExchange(
    story,
    key,
    "Mon aquarium est bleu.",
    "Je m'en souviendrai : AZUR_UNIQUE",
    null,
  );
  savePhoneExchange(
    story,
    otherKey,
    "Aquarium SECRET_AUTRE_CONTACT",
    "D'accord",
    null,
  );
  savePhoneExchange(
    id,
    key,
    "Aquarium SECRET_AUTRE_HISTOIRE",
    "D'accord",
    null,
  );
  for (let i = 0; i < 11; i++)
    savePhoneExchange(story, key, `Message ordinaire ${i}`, "Compris", null);
  const before = loadConversationContext(story);
  assert.doesNotMatch(before.privatePhoneContext, /AZUR_UNIQUE/);
  const prompt = JSON.stringify(
    buildBudgetedMessages(before, "Tu te souviens de mon aquarium ?").messages,
  );
  assert.match(prompt, /AZUR_UNIQUE/);
  assert.doesNotMatch(prompt, /SECRET_AUTRE_CONTACT|SECRET_AUTRE_HISTOIRE/);
  const response = await post(story, "send", {
    contactKey: key,
    message: "Et mon aquarium ?",
  });
  assert.equal(response.status, 200, await response.clone().text());
  assert.match(captured, /AZUR_UNIQUE/);
  assert.doesNotMatch(captured, /SECRET_AUTRE_CONTACT|SECRET_AUTRE_HISTOIRE/);
});

test("annulation SMS : accord explicite et rendez-vous unique", async () => {
  const story = startStory(ch.id, {
    title: "Annulation",
    personaName: "Nora",
  }).conversationId;
  const key = `main:${ch.id}`;
  savePhoneExchange(story, key, "On se retrouve au café ?", "Oui.", null);
  savePhoneExchange(
    story,
    key,
    "J'annule le rendez-vous.",
    "Tu es sûre ?",
    null,
  );
  assert.equal(getAutonomy(story).threads.length, 1);
  savePhoneExchange(story, key, "J'annule le rendez-vous.", "D'accord.", null);
  assert.equal(getAutonomy(story).threads.length, 0);
});

test("SMS : premier échange autorisé sans ouverture orale préalable", async () => {
  const story = startStory(ch.id, {
    title: "À distance",
    personaName: "Nora",
  }).conversationId;
  const r = await post(story, "send", {
    contactKey: `main:${ch.id}`,
    message: "Tu es là ?",
  });
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal((await r.json()).exchanges[0].outgoing, "Tu es là ?");
});

test("budget SMS : les plus anciens échanges sont retirés par paire, sans couper le dernier SMS", () => {
  const history = Array.from({ length: 10 }, (_, i) => ({
    id: i,
    contactKey: `main:${ch.id}`,
    outgoing: `Demande ${i} ` + "texte ".repeat(220),
    incoming: `Réponse ${i} ` + "texte ".repeat(220),
    narrativeTime: null,
    isRead: 1,
  }));
  const { messages, stats } = buildPhoneMessages(
    "Profil",
    "Réponds au SMS",
    history,
    "Dernier SMS exact",
  );
  assert.ok(stats.omittedRecentMessages! > 0);
  assert.ok(stats.estimatedPromptTokens <= 4000);
  assert.equal(messages[1].role, "user");
  assert.equal(messages.at(-1)?.content, "Dernier SMS exact");
  assert.match(messages.at(-2)?.content ?? "", /^Réponse 9 /);
  assert.equal(history.length, 10);
});
test("Initiative SMS : horloge, autonomie, silence, confidentialité, délai et idempotence", async () => {
  const story = startStory(ch.id, {
    title: "Initiatives",
    personaName: "Nora",
    scene: "Café",
    storyTime: "2026-10-12T10:00",
  }).conversationId;
  saveCharacterMessage(story, ch.id, "Bonjour");
  let time = "2026-10-12T10:00";
  const skip = (minutes: number) => {
    const state = updateAutonomy(story, {
      action: "timeskip",
      expectedTime: time,
      minutes,
      note: "PENSÉE PRIVÉE",
      acknowledgedIds: [],
    });
    time = state.storyTime;
    return state.timeline!.at(-1)!.id;
  };
  const settings = (level: string) =>
    updateAutonomy(story, { action: "settings", level, storyTime: time });
  const attempt = async (markerId: number) => {
    const r = await post(story, "initiative", { markerId });
    assert.equal(r.status, 200, await r.clone().text());
    return r.json();
  };
  const before = calls;
  settings("quiet");
  assert.equal((await attempt(skip(360))).exchangeId, null);
  settings("balanced");
  assert.equal((await attempt(skip(30))).exchangeId, null);
  assert.equal(calls, before);
  settings("proactive");
  answer = "AUCUN_SMS";
  const silent = skip(120);
  assert.equal((await attempt(silent)).exchangeId, null);
  assert.equal((await attempt(silent)).exchangeId, null);
  assert.equal(calls, before + 1);
  assert.equal((await attempt(skip(60))).exchangeId, null);
  answer = "Tu es disponible ce soir ?";
  const marker = skip(120);
  const event = await attempt(marker);
  assert.ok(event.exchangeId);
  assert.equal(event.exchanges[0].outgoing, "");
  assert.equal(event.exchanges[0].incoming, answer);
  assert.equal(event.exchanges[0].narrativeTime, time);
  assert.equal(event.contacts[0].unread, 1);
  assert.doesNotMatch(captured, /PENSÉE PRIVÉE|SECRET SMS|SACHA_PRIVÉ/);
  assert.equal((await attempt(marker)).exchangeId, null);
  assert.equal((await attempt(skip(240))).exchangeId, null); // unread
  assert.equal(calls, before + 2);
  assert.equal(
    (await post(id, "initiative", { markerId: marker })).status,
    200,
  );
  assert.equal(calls, before + 2);
  await post(story, "read", { contactKey: `main:${ch.id}` });
  const failed = skip(240);
  complete = false;
  assert.equal(
    (await post(story, "initiative", { markerId: failed })).status,
    502,
  );
  complete = true;
  assert.equal((await attempt(failed)).exchangeId, null);
  assert.equal(
    (await (await get(story, `main:${ch.id}`)).json()).exchanges.length,
    1,
  );
  settings("balanced");
  const { advanceStoryTime } = await import("../chat/autonomy.ts");
  skip(240); // cooldown since the failed attempt
  const agenda = updateAutonomy(story, {
    action: "add",
    title: "Répétition prévue",
    description: "Rendez-vous à confirmer",
    due: advanceStoryTime(time, 15),
    type: "plan",
  });
  const due = agenda.threads.find((t) => t.title === "Répétition prévue")!;
  const next = updateAutonomy(story, {
    action: "timeskip",
    expectedTime: time,
    minutes: 30,
    note: "",
    acknowledgedIds: [due.id],
  });
  const dueEvent = await attempt(next.timeline!.at(-1)!.id);
  assert.ok(dueEvent.exchangeId);
  assert.match(captured, /Répétition prévue/);
  assert.equal(next.threads.find((t) => t.id === due.id)?.status, "open");
  answer = "Réponse privée";
});
