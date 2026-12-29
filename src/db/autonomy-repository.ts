import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./connection.ts";
import { MemoryWorkflowError } from "../memory/memory-types.ts";
import {
  AUTONOMY_LEVELS,
  readAutonomySettings,
  validStoryTime,
  advanceStoryTime,
  dueBetween,
  type AutonomyContext,
  type NarrativeThread,
} from "../chat/autonomy.ts";

export function toneObject(value: unknown): Record<string, unknown> {
  try {
    const v = JSON.parse(String(value));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
export function readAutonomy(
  db: DatabaseSync,
  conversationId: number,
  storyId: number,
  characterId: number,
  tone: Record<string, unknown>,
): AutonomyContext {
  const settings = readAutonomySettings(tone);
  const counts = db
    .prepare(
      `SELECT COUNT(*) AS turns, COALESCE(MAX(CASE WHEN json_valid(metadata_json) THEN CASE WHEN json_extract(metadata_json,'$.kind') IN ('initiative','initiative_nudge') THEN sequence_number END END),0) AS lastInitiative FROM messages WHERE conversation_id=? AND sender_type='character' AND character_id=? AND NOT EXISTS (SELECT 1 FROM messages c WHERE c.supersedes_message_id=messages.id)`,
    )
    .get(conversationId, characterId)!;
  const since = Number(
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM messages WHERE conversation_id=? AND sender_type='character' AND character_id=? AND sequence_number>? AND NOT EXISTS (SELECT 1 FROM messages c WHERE c.supersedes_message_id=messages.id)`,
      )
      .get(conversationId, characterId, Number(counts.lastInitiative))!.n,
  );
  const threads = db
    .prepare(
      `SELECT t.id,t.title,t.description,t.due_story_datetime AS due,t.status,t.importance,t.thread_type AS type,t.source_message_id AS sourceMessageId,
        CASE WHEN json_valid(t.trigger_conditions_json) THEN json_extract(t.trigger_conditions_json,'$.participants') END AS participants,
        CASE WHEN json_valid(t.trigger_conditions_json) THEN json_extract(t.trigger_conditions_json,'$.location') END AS location
        FROM story_threads t WHERE t.story_id=? AND t.initiated_by_type='character' AND t.initiated_by_id=? AND t.visibility='visible' AND t.status IN ('open','announced','in_progress') AND (t.source_message_id IS NULL OR EXISTS (SELECT 1 FROM messages m WHERE m.id=t.source_message_id AND m.conversation_id=? AND NOT EXISTS(SELECT 1 FROM messages c WHERE c.supersedes_message_id=m.id))) ORDER BY CASE WHEN ?!='' AND t.due_story_datetime IS NOT NULL AND t.due_story_datetime<=? THEN 0 WHEN t.due_story_datetime IS NOT NULL THEN 1 ELSE 2 END,t.due_story_datetime ASC,t.importance DESC,t.id DESC LIMIT 30`,
    )
    .all(
      storyId,
      characterId,
      conversationId,
      settings.storyTime,
      settings.storyTime,
    ) as NarrativeThread[];
  return {
    ...settings,
    turns: Number(counts.turns),
    sinceInitiative: since,
    threads,
  };
}
function scope(db: DatabaseSync, id: number) {
  const row = db
    .prepare(
      `SELECT conv.story_id AS storyId,s.tone_json AS tone, c.id AS characterId, conv.status, s.status AS storyStatus, c.status AS characterStatus FROM conversations conv JOIN stories s ON s.id=conv.story_id JOIN story_cast sc ON sc.story_id=s.id JOIN characters c ON c.id=sc.character_id JOIN current_character_core core ON core.character_id=c.id WHERE conv.id=? ORDER BY CASE WHEN sc.role='main' THEN 0 ELSE 1 END,c.id LIMIT 1`,
    )
    .get(id);
  if (!row) throw new MemoryWorkflowError(404, "Histoire introuvable.");
  if (
    row.status !== "active" ||
    row.storyStatus !== "active" ||
    row.characterStatus === "archived"
  )
    throw new MemoryWorkflowError(409, "Cette histoire est en lecture seule.");
  return {
    storyId: Number(row.storyId),
    characterId: Number(row.characterId),
    tone: toneObject(row.tone),
  };
}
export function getAutonomy(id: number) {
  const db = openDatabase();
  try {
    const s = scope(db, id);
    return withCandidates(
      db,
      id,
      s,
      readAutonomy(db, id, s.storyId, s.characterId, s.tone),
    );
  } finally {
    db.close();
  }
}
function withCandidates(
  db: DatabaseSync,
  id: number,
  s: ReturnType<typeof scope>,
  state: AutonomyContext,
) {
  const agendaCandidates = db
    .prepare(
      `SELECT m.id,m.title,m.content,m.event_datetime AS due
    FROM memory_items m WHERE m.source_conversation_id=? AND m.story_id=? AND m.character_id=?
    AND m.review_status IN ('approved','corrected') AND m.lifecycle_status='active'
    AND m.memory_type IN ('promise','event')
    AND EXISTS (SELECT 1 FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id WHERE ms.memory_id=m.id AND msg.conversation_id=? AND msg.sender_type='character' AND msg.character_id=?)
    AND NOT EXISTS (SELECT 1 FROM memory_sources ms JOIN messages c ON c.supersedes_message_id=ms.message_id WHERE ms.memory_id=m.id)
    AND NOT EXISTS (SELECT 1 FROM story_threads t WHERE t.story_id=m.story_id AND json_valid(t.trigger_conditions_json) AND json_extract(t.trigger_conditions_json,'$.memoryId')=m.id)
    ORDER BY m.id DESC LIMIT 20`,
    )
    .all(id, s.storyId, s.characterId, id, s.characterId) as NonNullable<
    AutonomyContext["agendaCandidates"]
  >;
  const timeline = db
    .prepare(
      `SELECT id,kind,from_time AS "from",to_time AS "to",note FROM story_time_markers WHERE story_id=? ORDER BY id DESC LIMIT 50`,
    )
    .all(s.storyId) as NonNullable<AutonomyContext["timeline"]>;
  return { ...state, agendaCandidates, timeline: timeline.reverse() };
}
export function updateAutonomy(id: number, body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new MemoryWorkflowError(400, "Paramètres invalides.");
  const b = body as Record<string, unknown>;
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    const s = scope(db, id);
    if (
      b.action === "settings" &&
      Object.keys(b).every((k) =>
        ["action", "level", "storyTime"].includes(k),
      ) &&
      AUTONOMY_LEVELS.includes(b.level as never) &&
      validStoryTime(b.storyTime)
    ) {
      const currentTime = readAutonomySettings(s.tone).storyTime;
      if (currentTime && b.storyTime !== currentTime)
        throw new MemoryWorkflowError(
          409,
          "L’horloge est déjà définie. Utilise Avancer dans le temps ; un retour en arrière nécessitera un flashback séparé.",
        );
      if (!currentTime && b.storyTime)
        db.prepare(
          "INSERT INTO story_time_markers(story_id,conversation_id,kind,to_time) VALUES(?,?,'anchor',?)",
        ).run(s.storyId, id, b.storyTime);
      db.prepare(
        "UPDATE stories SET tone_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      ).run(
        JSON.stringify({
          ...s.tone,
          simchatAutonomy: { level: b.level, storyTime: b.storyTime },
        }),
        s.storyId,
      );
    } else if (
      b.action === "fromMemory" &&
      Object.keys(b).every((k) => ["action", "memoryId"].includes(k)) &&
      Number.isSafeInteger(b.memoryId) &&
      Number(b.memoryId) > 0
    ) {
      // Only a validated memory with a source in this very conversation can
      // become a project. The explicit user action confirms it is still open.
      const memory = db
        .prepare(
          `SELECT m.id,m.title,m.content,m.memory_type,m.importance,m.event_datetime, (SELECT ms.message_id FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id WHERE ms.memory_id=m.id AND msg.conversation_id=? AND msg.sender_type='character' AND msg.character_id=? AND NOT EXISTS(SELECT 1 FROM messages c WHERE c.supersedes_message_id=msg.id) ORDER BY msg.sequence_number DESC LIMIT 1) AS sourceId FROM memory_items m WHERE m.id=? AND m.source_conversation_id=? AND m.story_id=? AND m.character_id=? AND m.review_status IN ('approved','corrected') AND m.lifecycle_status='active' AND m.memory_type IN ('promise','event') AND NOT EXISTS (SELECT 1 FROM memory_sources ms JOIN messages correction ON correction.supersedes_message_id=ms.message_id WHERE ms.memory_id=m.id)`,
        )
        .get(
          id,
          s.characterId,
          Number(b.memoryId),
          id,
          s.storyId,
          s.characterId,
        );
      if (!memory || memory.sourceId === null)
        throw new MemoryWorkflowError(
          404,
          "Souvenir validé avec source du personnage introuvable.",
        );
      if (
        db
          .prepare(
            "SELECT 1 FROM story_threads WHERE story_id=? AND initiated_by_id=? AND initiated_by_type='character' AND CASE WHEN json_valid(trigger_conditions_json) THEN json_extract(trigger_conditions_json,'$.memoryId') END=?",
          )
          .get(s.storyId, s.characterId, Number(b.memoryId))
      )
        throw new MemoryWorkflowError(
          409,
          "Ce souvenir a déjà été suivi comme projet.",
        );
      if (
        readAutonomy(db, id, s.storyId, s.characterId, s.tone).threads.length >=
        30
      )
        throw new MemoryWorkflowError(
          409,
          "Termine un projet avant d’en ajouter un autre.",
        );
      if (
        String(memory.title).length > 120 ||
        String(memory.content).length > 300
      )
        throw new MemoryWorkflowError(
          400,
          "Ce souvenir est trop long : ajoute un repère court dans Histoire et continuité.",
        );
      db.prepare(
        "INSERT INTO story_threads(story_id,title,description,thread_type,status,initiated_by_type,initiated_by_id,source_message_id,importance,trigger_conditions_json,due_story_datetime) VALUES(?,?,?,?,'open','character',?,?,?,?,?)",
      ).run(
        s.storyId,
        String(memory.title),
        String(memory.content),
        String(memory.memory_type),
        s.characterId,
        Number(memory.sourceId),
        Number(memory.importance),
        JSON.stringify({ memoryId: Number(b.memoryId) }),
        validStoryTime(memory.event_datetime) && memory.event_datetime
          ? memory.event_datetime
          : null,
      );
    } else if (
      (b.action === "add" || b.action === "edit") &&
      Object.keys(b).every((k) =>
        [
          "action",
          "id",
          "title",
          "description",
          "due",
          "type",
          "participants",
          "location",
        ].includes(k),
      ) &&
      typeof b.title === "string" &&
      b.title.trim() &&
      b.title.length <= 120 &&
      typeof b.description === "string" &&
      b.description.length <= 300 &&
      validStoryTime(b.due) &&
      (b.participants === undefined ||
        (typeof b.participants === "string" && b.participants.length <= 160)) &&
      (b.location === undefined ||
        (typeof b.location === "string" && b.location.length <= 120)) &&
      ["goal", "plan", "promise", "event"].includes(String(b.type))
    ) {
      const state = readAutonomy(db, id, s.storyId, s.characterId, s.tone);
      if (b.action === "edit") {
        if (
          !Number.isSafeInteger(b.id) ||
          !state.threads.some((t) => t.id === b.id)
        )
          throw new MemoryWorkflowError(
            404,
            "Projet introuvable ou déjà clos.",
          );
        const old = db
          .prepare(
            "SELECT trigger_conditions_json FROM story_threads WHERE id=?",
          )
          .get(Number(b.id));
        db.prepare(
          "UPDATE story_threads SET title=?,description=?,thread_type=?,due_story_datetime=?,trigger_conditions_json=? WHERE id=?",
        ).run(
          b.title.trim(),
          b.description.trim(),
          String(b.type),
          b.due || null,
          JSON.stringify({
            ...toneObject(old?.trigger_conditions_json),
            participants: b.participants ?? "",
            location: b.location ?? "",
          }),
          Number(b.id),
        );
      } else {
        if (b.id !== undefined)
          throw new MemoryWorkflowError(400, "Paramètres invalides.");
        if (state.threads.length >= 30)
          throw new MemoryWorkflowError(
            409,
            "Termine un projet avant d’en ajouter un autre.",
          );
        db.prepare(
          "INSERT INTO story_threads(story_id,title,description,thread_type,status,initiated_by_type,initiated_by_id,due_story_datetime,trigger_conditions_json) VALUES(?,?,?,?,'open','character',?,?,?)",
        ).run(
          s.storyId,
          b.title.trim(),
          b.description.trim(),
          String(b.type),
          s.characterId,
          b.due || null,
          JSON.stringify({
            participants: b.participants ?? "",
            location: b.location ?? "",
          }),
        );
      }
    } else if (
      b.action === "timeskip" &&
      Object.keys(b).every((k) =>
        [
          "action",
          "expectedTime",
          "minutes",
          "note",
          "acknowledgedIds",
        ].includes(k),
      ) &&
      typeof b.expectedTime === "string" &&
      Number.isSafeInteger(b.minutes) &&
      Number(b.minutes) > 0 &&
      Number(b.minutes) <= 31 * 24 * 60 &&
      typeof b.note === "string" &&
      b.note.length <= 500 &&
      Array.isArray(b.acknowledgedIds) &&
      b.acknowledgedIds.every((n) => Number.isSafeInteger(n) && n > 0)
    ) {
      const state = readAutonomy(db, id, s.storyId, s.characterId, s.tone);
      if (!state.storyTime || b.expectedTime !== state.storyTime)
        throw new MemoryWorkflowError(
          409,
          "L’horloge a changé ou n’est pas encore définie. Actualise la page.",
        );
      const next = advanceStoryTime(state.storyTime, Number(b.minutes));
      if (!next || !validStoryTime(next))
        throw new MemoryWorkflowError(400, "Date d’arrivée invalide.");
      const cutoff = db
        .prepare(
          "SELECT mark.to_time FROM story_flashbacks f JOIN story_time_markers mark ON mark.story_id=f.parent_story_id AND mark.kind='anchor' WHERE f.story_id=? ORDER BY mark.id LIMIT 1",
        )
        .get(s.storyId)?.to_time;
      if (typeof cutoff === "string" && next >= cutoff)
        throw new MemoryWorkflowError(
          409,
          "Ce saut atteindrait le début de l’histoire principale. Reviens au présent pour continuer.",
        );
      const crossed = dueBetween(state.threads, state.storyTime, next);
      const acknowledged = new Set(b.acknowledgedIds);
      if (crossed.some((t) => !acknowledged.has(t.id)))
        throw new MemoryWorkflowError(
          409,
          "Des engagements sont atteints pendant ce saut. Vérifie l’agenda avant de confirmer.",
        );
      if (
        !db
          .prepare("SELECT 1 FROM messages WHERE conversation_id=? LIMIT 1")
          .get(id)
      )
        throw new MemoryWorkflowError(409, "Commence d’abord l’histoire.");
      db.prepare(
        "UPDATE stories SET tone_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      ).run(
        JSON.stringify({
          ...s.tone,
          simchatAutonomy: { level: state.level, storyTime: next },
        }),
        s.storyId,
      );
      const sequence = Number(
        db
          .prepare(
            "SELECT COALESCE(MAX(sequence_number),0)+1 AS n FROM messages WHERE conversation_id=?",
          )
          .get(id)?.n,
      );
      const markerMessage = db
        .prepare(
          "INSERT INTO messages(conversation_id,sequence_number,sender_type,content,metadata_json) VALUES(?,?,'narrator',?,?)",
        )
        .run(
          id,
          sequence,
          `Saut temporel validé : de ${state.storyTime} à ${next}. ${b.note.trim() ? "Repère fourni : " + b.note.trim() + " " : ""}Les événements intermédiaires non établis restent indéterminés.`,
          JSON.stringify({
            kind: "timeskip",
            from: state.storyTime,
            to: next,
            crossed: crossed.map((t) => t.id),
          }),
        );
      db.prepare(
        "INSERT INTO story_time_markers(story_id,conversation_id,kind,from_time,to_time,note,source_message_id) VALUES(?,?,'timeskip',?,?,?,?)",
      ).run(
        s.storyId,
        id,
        state.storyTime,
        next,
        b.note.trim(),
        Number(markerMessage.lastInsertRowid),
      );
      // A time jump starts a new shared scene; presence must be confirmed again.
      db.prepare(
        "UPDATE secondary_presence_intervals SET end_sequence=? WHERE end_sequence IS NULL AND actor_id IN (SELECT id FROM conversation_secondary_cast WHERE conversation_id=?)",
      ).run(sequence, id);
      db.prepare(
        "UPDATE conversation_secondary_cast SET present_since=NULL WHERE conversation_id=?",
      ).run(id);
    } else if (
      b.action === "resolve" &&
      Object.keys(b).every((k) => ["action", "id", "status"].includes(k)) &&
      Number.isSafeInteger(b.id) &&
      Number(b.id) > 0 &&
      (b.status === "completed" || b.status === "cancelled")
    ) {
      const state = readAutonomy(db, id, s.storyId, s.characterId, s.tone);
      if (!state.threads.some((t) => t.id === b.id))
        throw new MemoryWorkflowError(404, "Projet introuvable ou déjà clos.");
      db.prepare(
        "UPDATE story_threads SET status=?,resolved_at=CURRENT_TIMESTAMP WHERE id=?",
      ).run(b.status, Number(b.id));
    } else
      throw new MemoryWorkflowError(400, "Paramètres d’autonomie invalides.");
    const result = withCandidates(
      db,
      id,
      s,
      readAutonomy(
        db,
        id,
        s.storyId,
        s.characterId,
        toneObject(
          db.prepare("SELECT tone_json FROM stories WHERE id=?").get(s.storyId)
            ?.tone_json,
        ),
      ),
    );
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.close();
  }
}
