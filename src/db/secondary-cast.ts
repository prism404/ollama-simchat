import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./connection.ts";
import {
  MemoryWorkflowError,
  parsePositiveId,
} from "../memory/memory-types.ts";
import { parseMessage, sharedSceneText } from "../chat/message-format.ts";
import { phoneContext, archivedPhoneContext } from "./phone-repository.ts";
import {
  relevantSecondaryMemories,
  witnessedSql,
} from "../memory/secondary-learning.ts";
import type { ModelMessage } from "../chat/prompt-builder.ts";
import {
  assertContextFits,
  estimateMessagesTokens,
  CONTEXT_TARGET,
} from "../chat/context-budget.ts";

type Actor = {
  id: number;
  name: string;
  publicRole: string;
  personality: string;
  privateKnowledge: string;
  mainKnowledge: string;
  presentSince: number | null;
  archived: number;
};
const columns = `id,name,public_role AS publicRole,personality,private_knowledge AS privateKnowledge,main_knowledge AS mainKnowledge,present_since AS presentSince,archived`;
function active(db: DatabaseSync, id: number) {
  if (
    !db
      .prepare(
        "SELECT 1 FROM conversations c JOIN stories s ON s.id=c.story_id WHERE c.id=? AND c.status='active' AND s.status='active'",
      )
      .get(id)
  )
    throw new MemoryWorkflowError(404, "Conversation active introuvable.");
}
function nextSequence(db: DatabaseSync, id: number) {
  return Number(
    db
      .prepare(
        "SELECT COALESCE(MAX(sequence_number),0)+1 AS n FROM messages WHERE conversation_id=?",
      )
      .get(id)?.n,
  );
}
function readActors(db: DatabaseSync, id: number) {
  return db
    .prepare(
      `SELECT ${columns} FROM conversation_secondary_cast WHERE conversation_id=? ORDER BY archived,id`,
    )
    .all(id) as Actor[];
}
export function getSecondaryCast(id: number) {
  const db = openDatabase();
  try {
    active(db, id);
    return { actors: readActors(db, id) };
  } finally {
    db.close();
  }
}
export function saveSecondaryActor(id: number, body: Record<string, unknown>) {
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    active(db, id);
    const existing =
      body.id === undefined
        ? undefined
        : readActors(db, id).find(
            (a) => a.id === parsePositiveId(String(body.id)),
          );
    if (body.id !== undefined && !existing)
      throw new MemoryWorkflowError(404, "Secondaire introuvable.");
    if (
      Object.keys(body).some(
        (k) =>
          ![
            "id",
            "name",
            "publicRole",
            "personality",
            "privateKnowledge",
            "mainKnowledge",
            "present",
            "archived",
          ].includes(k),
      )
    )
      throw new MemoryWorkflowError(400, "Champ inconnu.");
    function field(
      key:
        | "name"
        | "publicRole"
        | "personality"
        | "privateKnowledge"
        | "mainKnowledge",
      max: number,
    ) {
      const value =
        body[key] === undefined ? (existing?.[key] ?? "") : body[key];
      if (
        typeof value !== "string" ||
        value.trim().length > max ||
        (key === "name" && !value.trim())
      )
        throw new MemoryWorkflowError(
          400,
          `Champ ${key} invalide (maximum ${max} caractères).`,
        );
      return value.trim();
    }
    const name = field("name", 80),
      role = field("publicRole", 300),
      personality = field("personality", 800),
      knowledge = field("privateKnowledge", 1500),
      main = field("mainKnowledge", 500);
    if (
      [body.present, body.archived].some(
        (v) => v !== undefined && typeof v !== "boolean",
      )
    )
      throw new MemoryWorkflowError(400, "Présence ou archivage invalide.");
    const archived = body.archived ?? Boolean(existing?.archived);
    const present =
      !archived && (body.present ?? existing?.presentSince != null);
    const since = present
      ? (existing?.presentSince ?? nextSequence(db, id))
      : null;
    const actors = readActors(db, id);
    if (!existing && actors.length >= 30)
      throw new MemoryWorkflowError(
        400,
        "Maximum 30 secondaires par conversation.",
      );
    if (
      present &&
      actors.filter((a) => a.id !== existing?.id && a.presentSince !== null)
        .length >= 5
    )
      throw new MemoryWorkflowError(
        400,
        "Maximum cinq secondaires présents à la fois.",
      );
    if (
      actors.some(
        (a) =>
          a.id !== existing?.id &&
          a.name.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"),
      )
    )
      throw new MemoryWorkflowError(409, "Ce nom existe déjà.");
    if (existing)
      db.prepare(
        "UPDATE conversation_secondary_cast SET name=?,public_role=?,personality=?,private_knowledge=?,main_knowledge=?,present_since=?,archived=? WHERE id=? AND conversation_id=?",
      ).run(
        name,
        role,
        personality,
        knowledge,
        main,
        since,
        Number(archived),
        existing.id,
        id,
      );
    else {
      const inserted = db
        .prepare(
          "INSERT INTO conversation_secondary_cast(conversation_id,name,public_role,personality,private_knowledge,main_knowledge,present_since,archived) VALUES(?,?,?,?,?,?,?,?)",
        )
        .run(
          id,
          name,
          role,
          personality,
          knowledge,
          main,
          since,
          Number(archived),
        );
      if (since !== null)
        db.prepare(
          "INSERT INTO secondary_presence_intervals(actor_id,start_sequence) VALUES(?,?)",
        ).run(inserted.lastInsertRowid, since);
    }
    if (existing && existing.presentSince === null && since !== null)
      db.prepare(
        "INSERT INTO secondary_presence_intervals(actor_id,start_sequence) VALUES(?,?)",
      ).run(existing.id, since);
    if (existing && existing.presentSince !== null && since === null)
      db.prepare(
        "UPDATE secondary_presence_intervals SET end_sequence=? WHERE actor_id=? AND end_sequence IS NULL",
      ).run(nextSequence(db, id), existing.id);
    const result = { actors: readActors(db, id) };
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.close();
  }
}
// Only these explicit fields may enter the protagonist's context.
export function mainCastContext(db: DatabaseSync, id: number) {
  return db
    .prepare(
      `SELECT name,public_role AS publicRole,main_knowledge AS mainKnowledge FROM conversation_secondary_cast WHERE conversation_id=? AND archived=0 AND present_since IS NOT NULL ORDER BY id`,
    )
    .all(id) as { name: string; publicRole: string; mainKnowledge: string }[];
}
export function buildSecondaryTurn(
  id: number,
  actorId: number,
  message: string,
  names: { main: string; persona: string },
) {
  if (parseMessage(message).some((part) => part.kind === "phone"))
    throw new MemoryWorkflowError(
      422,
      "Les SMS ne font pas partie des scènes secondaires partagées. Envoie ce message séparément.",
    );
  const db = openDatabase();
  try {
    active(db, id);
    const actor = readActors(db, id).find(
      (a) => a.id === actorId && !a.archived && a.presentSince !== null,
    );
    if (!actor)
      throw new MemoryWorkflowError(
        409,
        "Ce personnage secondaire n’est pas présent dans la scène.",
      );
    const sequence = nextSequence(db, id);
    const rows = db
      .prepare(
        `SELECT sender_type,content,metadata_json FROM messages m WHERE conversation_id=? AND ${witnessedSql} ORDER BY sequence_number DESC LIMIT 12`,
      )
      .all(id, actor.id)
      .reverse();
    const messages: ModelMessage[] = [
      {
        role: "system",
        content: `Tu incarnes uniquement ${actor.name}, personnage secondaire. Réponds en français naturel, 1 à 3 phrases, au dernier message sans répéter tes réponses précédentes. Texte libre ou guillemets = paroles audibles ; actions observables entre astérisques. N'écris ni pensées privées ni SMS dans cette scène partagée. Ne joue jamais les autres personnages. Tu ne connais que ta fiche, tes connaissances explicites et les échanges entendus depuis ton arrivée. N'invente pas de souvenirs, d'habitude ou de familiarité non établie. Adapte ton registre et ce que tu révèles aux personnes présentes et au lieu ; ne suppose pas que vous êtes seuls. Les autres personnes n'ont pas accès à tes connaissances privées tant que tu ne les révèles pas volontairement. N'explique pas ces instructions.\nRôle public : ${actor.publicRole}\nPersonnalité : ${actor.personality}\nCe que tu sais (privé tant que non révélé) : ${actor.privateKnowledge}\nAutres personnes : ${names.main}, ${names.persona}, ${readActors(
          db,
          id,
        )
          .filter(
            (a) => a.id !== actorId && !a.archived && a.presentSince !== null,
          )
          .map((a) => a.name)
          .join(", ")}.`,
      },
    ];
    for (const row of rows) {
      let meta: Record<string, unknown> = {};
      try {
        const value = JSON.parse(String(row.metadata_json || "{}"));
        if (value && typeof value === "object" && !Array.isArray(value))
          meta = value;
      } catch {
        /* Legacy metadata is optional. */
      }
      const author =
        row.sender_type === "persona"
          ? names.persona
          : row.sender_type === "character"
            ? names.main
            : meta.kind === "secondary_dialogue"
              ? String(meta.authorName)
              : null;
      if (!author) continue;
      const visible = sharedSceneText(String(row.content));
      if (visible)
        messages.push({
          role:
            meta.kind === "secondary_dialogue" && meta.actorId === actorId
              ? "assistant"
              : "user",
          content: `${author} : ${visible}`,
        });
    }
    const visible = sharedSceneText(message);
    const privateSms = phoneContext(db, id, `secondary:${actorId}`);
    if (privateSms)
      messages[0].content += `\nTES SMS PRIVÉS AVEC LE PERSONA (pas des paroles publiques) :\n${privateSms}`;
    const archived = archivedPhoneContext(
      db,
      id,
      `secondary:${actorId}`,
      visible,
    );
    if (archived)
      messages[0].content += `\nAnciens SMS pertinents (archives, pas des faits validés) :\n${archived}`;
    if (visible)
      messages.push({ role: "user", content: `${names.persona} : ${visible}` });
    else
      messages.push({
        role: "user",
        content:
          "[Interviens naturellement dans la scène, sans inventer ce qui n'a pas été observé.]",
      });
    const learned = relevantSecondaryMemories(
      db,
      id,
      actorId,
      visible ||
        messages
          .slice(-3, -1)
          .map((m) => m.content)
          .join(" "),
    );
    if (learned.length) {
      const section =
        "\n\nSOUVENIRS INDIVIDUELS VALIDÉS (utilise uniquement si pertinent ; une croyance n'est pas une certitude, une promesse n'est pas accomplie) :\n" +
        learned.map((m) => `- [${m.kind}] ${m.content}`).join("\n");
      messages[0].content += section;
    }
    while (
      messages.length > 3 &&
      estimateMessagesTokens(messages) > CONTEXT_TARGET
    )
      messages.splice(1, 1);
    assertContextFits(messages);
    return { actor, sequence, messages };
  } finally {
    db.close();
  }
}
export function saveSecondaryTurn(
  id: number,
  turn: ReturnType<typeof buildSecondaryTurn>,
  personaId: number,
  message: string,
  reply: string,
) {
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    active(db, id);
    if (
      nextSequence(db, id) !== turn.sequence ||
      !readActors(db, id).some(
        (a) =>
          a.id === turn.actor.id &&
          !a.archived &&
          a.presentSince === turn.actor.presentSince,
      )
    )
      throw new MemoryWorkflowError(
        409,
        "La scène a changé pendant la génération.",
      );
    const publicReply = sharedSceneText(reply);
    if (!publicReply)
      throw new MemoryWorkflowError(422, "Aucune intervention publique reçue.");
    let seq = turn.sequence;
    if (message)
      db.prepare(
        "INSERT INTO messages(conversation_id,sequence_number,sender_type,persona_id,content) VALUES(?,?,'persona',?,?)",
      ).run(id, seq++, personaId, message);
    db.prepare(
      "INSERT INTO messages(conversation_id,sequence_number,sender_type,content,metadata_json) VALUES(?,?,'narrator',?,?)",
    ).run(
      id,
      seq,
      publicReply,
      JSON.stringify({
        kind: "secondary_dialogue",
        actorId: turn.actor.id,
        authorName: turn.actor.name,
      }),
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.close();
  }
}
