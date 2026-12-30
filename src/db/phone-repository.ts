import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./connection.ts";
import { MemoryWorkflowError } from "../memory/memory-types.ts";

import type { PhoneContact, PhoneExchange } from "../chat/phone-types.ts";

export function readPhoneHistory(
  db: DatabaseSync,
  id: number,
  key: string,
  limit = 12,
): PhoneExchange[] {
  return db
    .prepare(
      "SELECT id,contact_key AS contactKey,outgoing,incoming,narrative_time AS narrativeTime,is_read AS isRead FROM phone_exchanges WHERE conversation_id=? AND contact_key=? ORDER BY id DESC LIMIT ?",
    )
    .all(id, key, limit)
    .reverse() as PhoneExchange[];
}
export function phoneContext(db: DatabaseSync, id: number, key: string) {
  return readPhoneHistory(db, id, key, 6)
    .map((e) => `Persona : ${e.outgoing}\nToi : ${e.incoming}`)
    .reverse()
    .reduce<string[]>((items, entry) => {
      if (items.join("\n").length + entry.length <= 2400) items.unshift(entry);
      return items;
    }, [])
    .join("\n");
}
function scope(db: DatabaseSync, id: number, write = false) {
  const row = db
    .prepare(
      `SELECT c.status,s.status AS storyStatus, f.character_name AS flashbackName, ch.name, ch.id AS characterId, ch.status AS characterStatus FROM conversations c JOIN stories s ON s.id=c.story_id JOIN story_cast sc ON sc.story_id=s.id JOIN characters ch ON ch.id=sc.character_id JOIN current_character_core core ON core.character_id=ch.id LEFT JOIN story_flashbacks f ON f.conversation_id=c.id WHERE c.id=? ORDER BY CASE WHEN sc.role='main' THEN 0 ELSE 1 END,ch.id LIMIT 1`,
    )
    .get(id);
  if (!row) throw new MemoryWorkflowError(404, "Conversation introuvable.");
  if (
    write &&
    (row.status !== "active" ||
      row.storyStatus !== "active" ||
      row.characterStatus === "archived")
  )
    throw new MemoryWorkflowError(409, "Conversation en lecture seule.");
  return row;
}
function contacts(db: DatabaseSync, id: number, write = false): PhoneContact[] {
  const s = scope(db, id, write);
  const rows = db
    .prepare(
      "SELECT id,name,archived FROM conversation_secondary_cast WHERE conversation_id=? AND (archived=0 OR EXISTS(SELECT 1 FROM phone_exchanges p WHERE p.conversation_id=? AND p.contact_key='secondary:'||conversation_secondary_cast.id)) ORDER BY archived,id",
    )
    .all(id, id);
  return [
    {
      key: `main:${s.characterId}`,
      name: String(s.flashbackName ?? s.name),
      kind: "main",
    },
    ...rows.map((r) => ({
      key: `secondary:${r.id}`,
      name: String(r.name),
      kind: "secondary" as const,
      actorId: Number(r.id),
      archived: Number(r.archived),
    })),
  ];
}
export function getPhone(id: number, key?: string) {
  const db = openDatabase();
  try {
    const list = contacts(db, id);
    if (key !== undefined && !list.some((c) => c.key === key))
      throw new MemoryWorkflowError(404, "Contact introuvable dans ce récit.");
    return {
      contacts: list.map((c) => ({
        ...c,
        unread: Number(
          db
            .prepare(
              "SELECT COUNT(*) AS n FROM phone_exchanges WHERE conversation_id=? AND contact_key=? AND is_read=0",
            )
            .get(id, c.key)?.n,
        ),
        last: readPhoneHistory(db, id, c.key, 1).at(-1) ?? null,
      })),
      exchanges: key ? readPhoneHistory(db, id, key, 100) : [],
    };
  } finally {
    db.close();
  }
}
export function markPhoneRead(id: number, key: string) {
  const db = openDatabase();
  try {
    if (!contacts(db, id).some((c) => c.key === key))
      throw new MemoryWorkflowError(404, "Contact introuvable.");
    db.prepare(
      "UPDATE phone_exchanges SET is_read=1 WHERE conversation_id=? AND contact_key=?",
    ).run(id, key);
  } finally {
    db.close();
  }
}
export function getPhoneTarget(id: number, key: string) {
  const db = openDatabase();
  try {
    const contact = contacts(db, id, true).find(
      (c) => c.key === key && !c.archived,
    );
    if (!contact)
      throw new MemoryWorkflowError(404, "Contact indisponible dans ce récit.");
    return {
      contact,
      history: readPhoneHistory(db, id, key, 10),
      actor: contact.actorId
        ? db
            .prepare(
              "SELECT public_role,personality,private_knowledge FROM conversation_secondary_cast WHERE conversation_id=? AND id=?",
            )
            .get(id, contact.actorId)
        : null,
    };
  } finally {
    db.close();
  }
}
export function savePhoneExchange(
  id: number,
  key: string,
  outgoing: string,
  incoming: string,
  time: string | null,
) {
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    const contact = contacts(db, id, true).find(
      (c) => c.key === key && !c.archived,
    );
    if (!contact) throw new MemoryWorkflowError(409, "Contact indisponible.");
    const trace = db
      .prepare(
        "INSERT INTO messages(conversation_id,sequence_number,sender_type,content,metadata_json) VALUES(?,(SELECT COALESCE(MAX(sequence_number),0)+1 FROM messages WHERE conversation_id=?),'narrator','Échange SMS privé',?)",
      )
      .run(id, id, JSON.stringify({ kind: "phone_trace", contactKey: key }));
    const result = db
      .prepare(
        "INSERT INTO phone_exchanges(conversation_id,contact_key,trace_message_id,outgoing,incoming,narrative_time) VALUES(?,?,?,?,?,?)",
      )
      .run(id, key, trace.lastInsertRowid, outgoing, incoming, time);
    db.exec("COMMIT");
    return Number(result.lastInsertRowid);
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.close();
  }
}
