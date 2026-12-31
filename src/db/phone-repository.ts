import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./connection.ts";
import { MemoryWorkflowError } from "../memory/memory-types.ts";

import type { PhoneContact, PhoneExchange } from "../chat/phone-types.ts";
import { dueBetween, type AutonomyContext } from "../chat/autonomy.ts";
import {
  acceptedPhoneMeeting,
  explicitMeetingCancellation,
} from "../chat/phone-continuity.ts";
import { observedArrival } from "../chat/spatial-context.ts";
import { parseMessage, sharedSceneText } from "../chat/message-format.ts";
import { witnessedSql } from "../memory/secondary-learning.ts";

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
    .map(
      (e) =>
        `${e.narrativeTime ? `[${e.narrativeTime}]\n` : ""}${e.outgoing ? `Persona : ${e.outgoing}\n` : ""}Toi : ${e.incoming}`,
    )
    .reverse()
    .reduce<string[]>((items, entry) => {
      if (items.join("\n").length + entry.length <= 2400) items.unshift(entry);
      return items;
    }, [])
    .join("\n");
}

// Recall actual private correspondence, not inferred or validated facts.
// The indexed conversation/contact scope is applied before searching old text.
export function archivedPhoneContext(
  db: DatabaseSync,
  id: number,
  key: string,
  query: string,
  recentLimit = 6,
) {
  const stop = new Set(
    "avec dans pour comme cette quand comment pourquoi alors encore aussi mais nous vous elles leurs notre votre suis sont était être avoir aller bien plus tout tous elle cela salut bonjour merci vraiment peux veut veux".split(
      " ",
    ),
  );
  const terms = [
    ...new Set(
      (
        query.toLocaleLowerCase("fr").match(/[\p{L}\p{N}]{4,40}/gu) ?? []
      ).filter((t) => !stop.has(t)),
    ),
  ].slice(0, 5);
  if (!terms.length) return "";
  const recent = readPhoneHistory(db, id, key, recentLimit);
  if (recent.length < recentLimit) return "";
  const rows = db
    .prepare(
      `SELECT outgoing,incoming,narrative_time AS time FROM phone_exchanges WHERE conversation_id=? AND contact_key=? AND id<? AND (${terms.map(() => "instr(lower(outgoing || ' ' || incoming),?)>0").join(" OR ")}) ORDER BY id DESC LIMIT 2`,
    )
    .all(id, key, recent[0].id, ...terms);
  return rows
    .reverse()
    .map(
      (r) =>
        `${r.time ? `[${r.time}] ` : ""}Persona : ${String(r.outgoing).slice(0, 150)}\nToi : ${String(r.incoming).slice(0, 200)}`,
    )
    .join("\n");
}

export function recallPhoneArchive(
  id: number,
  key: string,
  query: string,
  recentLimit = 6,
) {
  const db = openDatabase();
  try {
    return archivedPhoneContext(db, id, key, query, recentLimit);
  } finally {
    db.close();
  }
}

function activeSmsMeetings(db: DatabaseSync, id: number) {
  return db
    .prepare(
      `SELECT t.id,json_extract(t.trigger_conditions_json,'$.smsMeeting') AS location FROM story_threads t JOIN messages m ON m.id=t.source_message_id WHERE m.conversation_id=? AND t.status IN ('open','announced','in_progress') AND json_valid(t.trigger_conditions_json) AND json_extract(t.trigger_conditions_json,'$.smsMeeting') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM messages c WHERE c.supersedes_message_id=m.id)`,
    )
    .all(id);
}

function meetingPlaceKey(value: string) {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("fr")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(
      (word) =>
        word &&
        !["au", "aux", "à", "le", "la", "les", "de", "du", "des"].includes(
          word,
        ),
    )
    .sort()
    .join(" ");
}

export function completeObservedSmsMeeting(
  db: DatabaseSync,
  id: number,
  content: string,
  messageId: number,
) {
  const meetings = activeSmsMeetings(db, id);
  if (!meetings.length) return;
  const subject = scope(db, id);
  const name = String(subject.flashbackName ?? subject.name);
  const places = parseMessage(content)
    .filter((p) => p.kind === "action")
    .flatMap((p) => p.text.split(/(?<=[.!?;])\s+/u))
    .map((s) => observedArrival(s.trim(), name)?.place)
    .filter(Boolean);
  const matching = meetings.filter((m) =>
    places.some(
      (p) =>
        p &&
        meetingPlaceKey(p) &&
        meetingPlaceKey(p) === meetingPlaceKey(String(m.location)),
    ),
  );
  if (matching.length === 1)
    db.prepare(
      "UPDATE story_threads SET status='completed',resolved_message_id=?,resolved_at=CURRENT_TIMESTAMP WHERE id=?",
    ).run(messageId, matching[0].id!);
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
      observed: contact.actorId
        ? db
            .prepare(
              `SELECT sender_type,content,metadata_json FROM messages m WHERE conversation_id=? AND ${witnessedSql} AND (sender_type IN ('persona','character') OR (sender_type='narrator' AND json_valid(metadata_json) AND json_extract(metadata_json,'$.kind')='secondary_dialogue')) ORDER BY sequence_number DESC LIMIT 6`,
            )
            .all(id, contact.actorId)
            .reverse()
            .map((r) => ({
              sender: r.sender_type,
              text: sharedSceneText(String(r.content)),
            }))
            .filter((r) => r.text)
            .slice(-3)
            .map(
              (r) =>
                `${r.sender === "persona" ? "Persona" : r.sender === "character" ? "Personnage principal" : "Intervention secondaire"} : ${r.text.slice(0, 180)}`,
            )
            .join("\n")
        : "",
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
  markerId?: number,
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
    const meeting =
      contact.kind === "main"
        ? acceptedPhoneMeeting(outgoing, incoming, time ?? "")
        : null;
    if (
      contact.kind === "main" &&
      explicitMeetingCancellation(outgoing, incoming)
    ) {
      const meetings = activeSmsMeetings(db, id);
      if (meetings.length === 1)
        db.prepare(
          "UPDATE story_threads SET status='cancelled',resolved_message_id=?,resolved_at=CURRENT_TIMESTAMP WHERE id=?",
        ).run(trace.lastInsertRowid, meetings[0].id!);
    }
    if (meeting) {
      const story = db
        .prepare("SELECT story_id FROM conversations WHERE id=?")
        .get(id)!;
      const characterId = Number(key.slice(5));
      const existing = db
        .prepare(
          `SELECT id FROM story_threads WHERE story_id=? AND initiated_by_type='character' AND initiated_by_id=? AND status IN ('open','announced','in_progress') AND json_valid(trigger_conditions_json) AND json_extract(trigger_conditions_json,'$.smsMeeting')=?`,
        )
        .get(
          story.story_id!,
          characterId,
          meeting.location.toLocaleLowerCase("fr"),
        );
      const count = Number(
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM story_threads WHERE story_id=? AND initiated_by_type='character' AND initiated_by_id=? AND status IN ('open','announced','in_progress')",
          )
          .get(story.story_id!, characterId)?.n,
      );
      if (!existing && count < 30)
        db.prepare(
          `INSERT INTO story_threads(story_id,title,description,thread_type,status,initiated_by_type,initiated_by_id,source_message_id,importance,trigger_conditions_json,due_story_datetime) VALUES(?,?,?,'plan','announced','character',?,?,4,?,?)`,
        ).run(
          story.story_id!,
          `Rendez-vous ${meeting.location}`,
          meeting.description,
          characterId,
          trace.lastInsertRowid,
          JSON.stringify({
            smsMeeting: meeting.location.toLocaleLowerCase("fr"),
            location: meeting.location,
          }),
          meeting.due,
        );
    }
    if (
      markerId !== undefined &&
      db
        .prepare(
          "UPDATE phone_initiative_attempts SET status='sent' WHERE marker_id=? AND conversation_id=? AND status='attempted'",
        )
        .run(markerId, id).changes !== 1
    )
      throw new MemoryWorkflowError(409, "Initiative déjà traitée.");
    db.exec("COMMIT");
    return Number(result.lastInsertRowid);
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.close();
  }
}

// Only an actual, latest, confirmed timeskip can trigger an initiative. Reserve
// before contacting the model, including failures, to avoid automatic retries.
export function reservePhoneInitiative(
  id: number,
  markerId: number,
  state: AutonomyContext,
) {
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    const contact = contacts(db, id, true)[0];
    const marker = db
      .prepare(
        `SELECT t.from_time AS start,t.to_time AS end FROM story_time_markers t JOIN messages m ON m.id=t.source_message_id WHERE t.id=? AND t.conversation_id=? AND t.kind='timeskip' AND t.id=(SELECT MAX(id) FROM story_time_markers WHERE story_id=t.story_id) AND m.conversation_id=? AND m.sequence_number=(SELECT MAX(sequence_number) FROM messages WHERE conversation_id=?)`,
      )
      .get(markerId, id, id, id);
    let result: { contact: PhoneContact; commitments: string[] } | null = null;
    if (
      marker &&
      typeof marker.start === "string" &&
      marker.end === state.storyTime &&
      state.level !== "quiet" &&
      state.turns > 0
    ) {
      const minutes =
        (Date.parse(state.storyTime + ":00Z") -
          Date.parse(marker.start + ":00Z")) /
        60000;
      const crossed = dueBetween(state.threads, marker.start, state.storyTime);
      const gap = state.level === "proactive" ? 60 : 240;
      const previous = db
        .prepare(
          "SELECT narrative_time AS time FROM phone_initiative_attempts WHERE conversation_id=? AND status IN ('attempted','sent','failed','skipped') ORDER BY narrative_time DESC LIMIT 1",
        )
        .get(id)?.time;
      const cooldown = state.level === "proactive" ? 120 : 240;
      const unread = db
        .prepare(
          "SELECT 1 FROM phone_exchanges WHERE conversation_id=? AND contact_key=? AND is_read=0 LIMIT 1",
        )
        .get(id, contact.key);
      if (
        (crossed.length || minutes >= gap) &&
        !unread &&
        (typeof previous !== "string" ||
          Date.parse(state.storyTime + ":00Z") -
            Date.parse(previous + ":00Z") >=
            cooldown * 60000)
      ) {
        const inserted = db
          .prepare(
            "INSERT OR IGNORE INTO phone_initiative_attempts(marker_id,conversation_id,narrative_time,status) VALUES(?,?,?,'attempted')",
          )
          .run(markerId, id, state.storyTime);
        if (inserted.changes)
          result = {
            contact,
            commitments: crossed
              .slice(0, 3)
              .map((t) => `${t.title} (${t.due})`),
          };
      }
    }
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.close();
  }
}

export function finishPhoneInitiative(
  id: number,
  markerId: number,
  status: "failed" | "skipped",
) {
  const db = openDatabase();
  try {
    db.prepare(
      "UPDATE phone_initiative_attempts SET status=? WHERE conversation_id=? AND marker_id=? AND status='attempted'",
    ).run(status, id, markerId);
  } finally {
    db.close();
  }
}
