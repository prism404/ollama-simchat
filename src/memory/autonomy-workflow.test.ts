import assert from "node:assert/strict";
import { test, after } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";
import { chooseInitiative, validStoryTime } from "../chat/autonomy.ts";
import { advanceStoryTime } from "../chat/autonomy.ts";
const directory = mkdtempSync(join(tmpdir(), "simchat-autonomy-"));
process.env.CHARACTER_CHAT_DB = join(directory, "test.db");
execFileSync(process.execPath, ["src/db/init.ts"], { env: process.env });
const { openDatabase } = await import("../db/connection.ts");
const { saveCharacter, startStory } =
  await import("../db/character-repository.ts");
const { saveCharacterMessage, loadConversationContext } =
  await import("../db/chat-repository.ts");
const { getAutonomy, updateAutonomy } =
  await import("../db/autonomy-repository.ts");
const { buildModelMessages } = await import("../chat/prompt-builder.ts");
const { createAppServer } = await import("../server.ts");
const db = openDatabase();
const character = saveCharacter({ name: "Heeju" });
function story() {
  return startStory(character.id, {
    title: "Histoire test",
    personaName: "Rina",
    scene: "Ils attendent dans un café.",
  });
}
const servers: ReturnType<typeof createAppServer>[] = [];
after(async () => {
  await Promise.all(
    servers.map((s) => new Promise<void>((r) => s.close(() => r()))),
  );
  db.close();
  rmSync(directory, { recursive: true, force: true });
});
function stream(done = true, reason = "stop") {
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(c) {
      c.enqueue(
        new TextEncoder().encode(
          JSON.stringify({
            message: { content: "Je vais à ma répétition." },
            done,
            done_reason: reason,
          }) + "\n",
        ),
      );
      c.close();
    },
  });
}
async function app(generate: Parameters<typeof createAppServer>[1]) {
  const s = createAppServer(undefined, generate);
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}/api/conversations`;
}
const post = (root: string, id: number, endpoint: string, body: unknown = {}) =>
  fetch(`${root}/${id}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const rows = (id: number) =>
  db
    .prepare(
      "SELECT * FROM messages WHERE conversation_id=? ORDER BY sequence_number",
    )
    .all(id);

test("date initiale : ouverture datée dès la création, horloge isolée et FTS intact", () => {
  const { conversationId } = startStory(character.id, {
    title: "Chapitre daté",
    personaName: "Rina",
    storyTime: "2017-09-12T21:30",
  });
  assert.equal(getAutonomy(conversationId).storyTime, "2017-09-12T21:30");
  assert.equal(getAutonomy(conversationId).timeline?.length, 1);
  const message = saveCharacterMessage(
    conversationId,
    character.id,
    "Un médiator violet.",
  );
  assert.equal(rows(conversationId)[0].narrative_time, "2017-09-12T21:30");
  assert.ok(
    db
      .prepare(
        "SELECT rowid FROM messages_fts WHERE messages_fts MATCH 'médiator' AND rowid=?",
      )
      .get(message.id),
  );
  assert.throws(
    () =>
      startStory(character.id, {
        title: "Invalide",
        personaName: "Rina",
        storyTime: "2017-02-31T21:30",
      }),
    /invalides/,
  );
  assert.equal(getAutonomy(story().conversationId).storyTime, "");
});

test("autonomie : suivre un souvenir de promesse validé avec source et empêcher les doublons", () => {
  const a = story(),
    b = story(),
    ctx = loadConversationContext(a.conversationId);
  const source = saveCharacterMessage(
    a.conversationId,
    character.id,
    "Je te promets de venir samedi.",
  );
  const memory = Number(
    db
      .prepare(
        "INSERT INTO memory_items(story_id,character_id,persona_id,relationship_id,memory_type,scope,title,content,review_status,source_conversation_id) VALUES(?,?,?,?,'promise','relationship','Samedi','Il promet de venir samedi.','approved',?)",
      )
      .run(
        ctx.story.id,
        character.id,
        ctx.persona.id,
        ctx.relationship.id,
        a.conversationId,
      ).lastInsertRowid,
  );
  db.prepare(
    "INSERT INTO memory_sources(memory_id,message_id) VALUES(?,?)",
  ).run(memory, source.id);
  assert.throws(
    () =>
      updateAutonomy(b.conversationId, {
        action: "fromMemory",
        memoryId: memory,
      }),
    /introuvable/,
  );
  const data = updateAutonomy(a.conversationId, {
    action: "fromMemory",
    memoryId: memory,
  });
  assert.equal(data.threads[0].sourceMessageId, source.id);
  assert.equal(data.threads[0].due, null);
  assert.ok(!data.agendaCandidates?.some((c) => c.id === memory));
  assert.throws(
    () =>
      updateAutonomy(a.conversationId, {
        action: "fromMemory",
        memoryId: memory,
      }),
    /déjà/,
  );
});

test("autonomie : réglages isolés, échéances fictives et projets persistants hors historique récent", () => {
  const a = story(),
    b = story();
  assert.equal(getAutonomy(a.conversationId).level, "balanced");
  assert.equal(validStoryTime("2026-02-31T12:00"), false);
  updateAutonomy(a.conversationId, {
    action: "settings",
    level: "proactive",
    storyTime: "2026-10-10T18:00",
  });
  const data = updateAutonomy(a.conversationId, {
    action: "add",
    type: "plan",
    title: "Répétition",
    description: "Préparer son concert",
    due: "2026-10-10T17:00",
  });
  for (let i = 0; i < 20; i++)
    saveCharacterMessage(a.conversationId, character.id, "Échange " + i);
  const ctx = loadConversationContext(a.conversationId);
  assert.equal(ctx.autonomy.threads.length, 1);
  assert.equal(chooseInitiative(ctx.autonomy), "commitment");
  const prompt = buildModelMessages(ctx, "Bonjour")[0].content;
  assert.match(prompt, /Préparer son concert/);
  assert.match(prompt, /2026-10-10T18:00/);
  assert.doesNotMatch(
    buildModelMessages(loadConversationContext(b.conversationId), "Bonjour")[0]
      .content,
    /Préparer son concert/,
  );
  assert.throws(
    () =>
      updateAutonomy(b.conversationId, {
        action: "resolve",
        id: data.threads[0].id,
        status: "completed",
      }),
    /introuvable/,
  );
  assert.throws(
    () =>
      updateAutonomy(a.conversationId, {
        action: "settings",
        level: "proactive",
        storyTime: "2026-02-31T12:00",
      }),
    /invalides/,
  );
  updateAutonomy(a.conversationId, {
    action: "resolve",
    id: data.threads[0].id,
    status: "completed",
  });
  assert.equal(getAutonomy(a.conversationId).threads.length, 0);
  assert.equal(
    db
      .prepare("SELECT status FROM story_threads WHERE id=?")
      .get(data.threads[0].id)?.status,
    "completed",
  );
});
test("agenda : date, participants et lieu éditables, priorité aux échéances proches", () => {
  const a = story(),
    b = story();
  updateAutonomy(a.conversationId, {
    action: "settings",
    level: "balanced",
    storyTime: "2026-10-10T18:00",
  });
  const created = updateAutonomy(a.conversationId, {
    action: "add",
    type: "event",
    title: "Sortie",
    description: "Avec le groupe",
    due: "2026-10-11T12:00",
    participants: "Rina et Mina",
    location: "Café",
  });
  const id = created.threads[0].id;
  assert.equal(created.threads[0].participants, "Rina et Mina");
  assert.match(
    buildModelMessages(loadConversationContext(a.conversationId), "Salut")[0]
      .content,
    /upcoming/,
  );
  assert.throws(
    () =>
      updateAutonomy(b.conversationId, {
        action: "edit",
        id,
        type: "event",
        title: "Autre",
        description: "",
        due: "",
      }),
    /introuvable/,
  );
  const updated = updateAutonomy(a.conversationId, {
    action: "edit",
    id,
    type: "event",
    title: "Sortie",
    description: "Report",
    due: "2026-10-12T12:00",
    participants: "Rina et Mina",
    location: "Parc",
  });
  assert.equal(updated.threads[0].location, "Parc");
});

test("agenda : une promesse datée issue d'un souvenir validé conserve son échéance", () => {
  const a = story(),
    id = a.conversationId;
  const ctx = loadConversationContext(id);
  const source = saveCharacterMessage(
    id,
    character.id,
    "On se retrouve le 2026-10-11T12:00.",
  );
  const memory = Number(
    db
      .prepare(
        "INSERT INTO memory_items(story_id,character_id,persona_id,relationship_id,memory_type,scope,title,content,review_status,source_conversation_id,event_datetime) VALUES(?,?,?,?,'promise','relationship','Rendez-vous','Rendez-vous à midi.','approved',?,'2026-10-11T12:00')",
      )
      .run(ctx.story.id, character.id, ctx.persona.id, ctx.relationship.id, id)
      .lastInsertRowid,
  );
  db.prepare(
    "INSERT INTO memory_sources(memory_id,message_id) VALUES(?,?)",
  ).run(memory, source.id);
  assert.ok(getAutonomy(id).agendaCandidates?.some((c) => c.id === memory));
  assert.equal(
    updateAutonomy(id, { action: "fromMemory", memoryId: memory }).threads[0]
      .due,
    "2026-10-11T12:00",
  );
});
test("timeskip : confirmation des échéances, chronologie persistante sans inventer des paroles", () => {
  const a = story(),
    b = story();
  const id = a.conversationId;
  saveCharacterMessage(id, character.id, "Bonjour");
  updateAutonomy(id, {
    action: "settings",
    level: "balanced",
    storyTime: "2026-10-31T23:00",
  });
  const state = updateAutonomy(id, {
    action: "add",
    type: "event",
    title: "Rendez-vous",
    description: "Au café",
    due: "2026-11-01T10:00",
  });
  const request = {
    action: "timeskip",
    expectedTime: state.storyTime,
    minutes: 1440,
    note: "Journée calme",
    acknowledgedIds: [] as number[],
  };
  assert.equal(advanceStoryTime(state.storyTime, 1440), "2026-11-01T23:00");
  assert.throws(() => updateAutonomy(id, request), /engagements/);
  assert.equal(rows(id).length, 1);
  const done = updateAutonomy(id, {
    ...request,
    acknowledgedIds: [state.threads[0].id],
  });
  assert.equal(done.storyTime, "2026-11-01T23:00");
  assert.deepEqual(
    done.timeline?.map((t) => [t.kind, t.from, t.to]),
    [
      ["anchor", null, "2026-10-31T23:00"],
      ["timeskip", "2026-10-31T23:00", "2026-11-01T23:00"],
    ],
  );
  assert.equal(rows(id)[0].narrative_time, null);
  assert.equal(rows(id).at(-1)?.narrative_time, "2026-11-01T23:00");
  assert.equal(done.threads[0].status, "open");
  assert.equal(rows(id).at(-1)?.sender_type, "narrator");
  assert.match(String(rows(id).at(-1)?.content), /Journée calme/);
  assert.equal(getAutonomy(b.conversationId).storyTime, "");
  assert.throws(() => updateAutonomy(id, request), /horloge/);
  assert.equal(rows(id).length, 2);
});
test("autonomie : rythme adaptatif et un seul appel de génération, délai persistant", async () => {
  const a = story();
  let calls = 0;
  let prompt = "";
  updateAutonomy(a.conversationId, {
    action: "settings",
    level: "proactive",
    storyTime: "",
  });
  for (let i = 0; i < 2; i++)
    saveCharacterMessage(a.conversationId, character.id, "Ancien message");
  assert.equal(chooseInitiative(getAutonomy(a.conversationId)), "personal");
  const root = await app(async (m) => {
    calls++;
    prompt = m[0].content;
    return stream();
  });
  const r = await post(root, a.conversationId, "messages", {
    message: "Salut",
  });
  assert.equal(r.status, 200);
  await r.text();
  assert.equal(calls, 1);
  assert.match(prompt, /initiative liée à un objectif/);
  assert.equal(
    JSON.parse(String(rows(a.conversationId).at(-1)?.metadata_json)).kind,
    "initiative_nudge",
  );
  assert.equal(chooseInitiative(getAutonomy(a.conversationId)), "natural");
  updateAutonomy(a.conversationId, {
    action: "settings",
    level: "quiet",
    storyTime: "",
  });
  assert.equal(
    chooseInitiative({ ...getAutonomy(a.conversationId), sinceInitiative: 99 }),
    "natural",
  );
});
test("initiative : un seul message personnage, pas de fausse parole, modèle et protection concurrente", async () => {
  const a = story();
  saveCharacterMessage(a.conversationId, character.id, "Bonjour");
  let release!: () => void;
  const wait = new Promise<void>((r) => {
    release = r;
  });
  let entered!: () => void;
  const started = new Promise<void>((r) => {
    entered = r;
  });
  const root = await app(async (m, model) => {
    assert.equal(model, "test:9b");
    assert.match(m.at(-1)!.content, /pas une parole ni une action/);
    entered();
    await wait;
    return stream();
  });
  const pending = post(root, a.conversationId, "initiative", {
    model: "test:9b",
  });
  await started;
  assert.equal((await fetch(`${root}/${a.conversationId}/story`)).status, 200);
  assert.equal(
    (await fetch(`${root}/${a.conversationId}/messages`)).status,
    200,
  );
  assert.equal((await post(root, a.conversationId, "initiative")).status, 409);
  assert.equal(
    (await post(root, a.conversationId, "messages", { message: "Test" }))
      .status,
    409,
  );
  assert.equal(
    (
      await post(root, a.conversationId, "autonomy", {
        action: "settings",
        level: "quiet",
        storyTime: "",
      })
    ).status,
    409,
  );
  release();
  const r = await pending;
  assert.equal(r.status, 200);
  await r.text();
  const saved = rows(a.conversationId);
  assert.equal(saved.length, 2);
  assert.ok(saved.every((row) => row.sender_type === "character"));
  assert.equal(JSON.parse(String(saved[1].metadata_json)).kind, "initiative");
});
test("réponse répétée non enregistrée, reprise du dernier message sans le dupliquer", async () => {
  const { conversationId: id } = story();
  const repeated =
    "Heeju range ses affaires avec précision. Je vais me concentrer sur l’intégration des nouveaux projets et la coordination entre les équipes. Et toi, quelles sont tes priorités pour cette semaine ?";
  saveCharacterMessage(id, character.id, repeated);
  let calls = 0;
  const root = await app(async (m) => {
    calls++;
    assert.ok(
      m.some((x) => x.role === "user" && x.content.includes("On va manger ?")),
    );
    if (calls === 2) assert.match(m.at(-1)!.content, /resté sans réponse/);
    const text =
      calls === 1
        ? repeated
        : "Oui, tu connais un bon restaurant dans le quartier ?";
    return new ReadableStream({
      start(c) {
        c.enqueue(
          new TextEncoder().encode(
            JSON.stringify({ message: { content: text }, done: true }) + "\n",
          ),
        );
        c.close();
      },
    });
  });
  const first = await post(root, id, "messages", { message: "On va manger ?" });
  assert.match(await first.text(), /interrompue/);
  assert.deepEqual(
    rows(id).map((r) => r.sender_type),
    ["character", "persona"],
  );
  const second = await post(root, id, "initiative");
  assert.match(await second.text(), /restaurant/);
  assert.deepEqual(
    rows(id).map((r) => r.sender_type),
    ["character", "persona", "character"],
  );
});
test("sortie de rôle : historique ignoré, réponse rejetée, reprise sans doublon", async () => {
  const { conversationId: id } = story();
  const previous = "[Pas d'information disponible ou non communique]";
  const invalid =
    "Je ne peux pas générer un dialogue ni une interaction sans plus de contexte, de personnages, ou d'instructions précises.";
  saveCharacterMessage(id, character.id, previous);
  let calls = 0;
  const root = await app(async (m) => {
    calls++;
    assert.equal(m.filter((x) => x.role === "system").length, 1);
    assert.doesNotMatch(
      JSON.stringify(m),
      /Pas d'information disponible|Je ne peux pas générer/,
    );
    assert.match(m.at(-1)!.content, /arriver au café/);
    if (calls === 2) assert.match(m.at(-1)!.content, /resté sans réponse/);
    return new ReadableStream({
      start(c) {
        c.enqueue(
          new TextEncoder().encode(
            JSON.stringify({
              message: {
                content:
                  calls === 1
                    ? invalid
                    : "*Heeju s'approche du comptoir.* Salut !",
              },
              done: true,
            }) + "\n",
          ),
        );
        c.close();
      },
    });
  });
  const first = await post(root, id, "messages", {
    message: "*Je vois Heeju arriver au café.*",
  });
  assert.match(await first.text(), /interrompue/);
  assert.equal(rows(id).length, 2);
  const next = await post(root, id, "initiative");
  assert.match(await next.text(), /Salut/);
  assert.equal(rows(id).length, 3);
});
test("initiative : refus, flux incomplet et nouvelle tentative sans écriture partielle", async () => {
  const a = story();
  let calls = 0;
  const root = await app(async () => {
    calls++;
    return calls === 1
      ? stream(false)
      : calls === 2
        ? stream(true, "length")
        : stream();
  });
  assert.equal((await post(root, a.conversationId, "initiative")).status, 409);
  saveCharacterMessage(a.conversationId, character.id, "Bonjour");
  assert.equal(
    (
      await post(root, a.conversationId, "initiative", {
        message: "Fausse parole",
      })
    ).status,
    400,
  );
  for (let i = 0; i < 2; i++) {
    const r = await post(root, a.conversationId, "initiative");
    await r.text();
    assert.equal(rows(a.conversationId).length, 1);
  }
  await (await post(root, a.conversationId, "initiative")).text();
  assert.equal(rows(a.conversationId).length, 2);
  db.prepare("UPDATE conversations SET status='closed' WHERE id=?").run(
    a.conversationId,
  );
  assert.equal(
    (
      await post(root, a.conversationId, "autonomy", {
        action: "settings",
        level: "quiet",
        storyTime: "",
      })
    ).status,
    409,
  );
  assert.equal(calls, 3);
});
