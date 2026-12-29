import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "./connection.ts";
import { MemoryWorkflowError } from "../memory/memory-types.ts";
import {
  AUTONOMY_LEVELS,
  readAutonomySettings,
  validStoryTime,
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
      `SELECT t.id,t.title,t.description,t.due_story_datetime AS due,t.status,t.importance,t.thread_type AS type,t.source_message_id AS sourceMessageId FROM story_threads t WHERE t.story_id=? AND t.initiated_by_type='character' AND t.initiated_by_id=? AND t.visibility='visible' AND t.status IN ('open','announced','in_progress') AND (t.source_message_id IS NULL OR EXISTS (SELECT 1 FROM messages m WHERE m.id=t.source_message_id AND m.conversation_id=? AND NOT EXISTS(SELECT 1 FROM messages c WHERE c.supersedes_message_id=m.id))) ORDER BY CASE WHEN ?!='' AND t.due_story_datetime IS NOT NULL AND t.due_story_datetime<=? THEN 0 ELSE 1 END,t.importance DESC,t.id DESC LIMIT 30`,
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
    return readAutonomy(db, id, s.storyId, s.characterId, s.tone);
  } finally {
    db.close();
  }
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
          `SELECT m.id,m.title,m.content,m.memory_type,m.importance, (SELECT ms.message_id FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id WHERE ms.memory_id=m.id AND msg.conversation_id=? AND msg.sender_type='character' AND msg.character_id=? AND NOT EXISTS(SELECT 1 FROM messages c WHERE c.supersedes_message_id=msg.id) ORDER BY msg.sequence_number DESC LIMIT 1) AS sourceId FROM memory_items m WHERE m.id=? AND m.source_conversation_id=? AND m.story_id=? AND m.character_id=? AND m.review_status IN ('approved','corrected') AND m.lifecycle_status='active' AND m.memory_type IN ('promise','event') AND NOT EXISTS (SELECT 1 FROM memory_sources ms JOIN messages correction ON correction.supersedes_message_id=ms.message_id WHERE ms.memory_id=m.id)`,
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
        "INSERT INTO story_threads(story_id,title,description,thread_type,status,initiated_by_type,initiated_by_id,source_message_id,importance,trigger_conditions_json) VALUES(?,?,?,?,'open','character',?,?,?,?)",
      ).run(
        s.storyId,
        String(memory.title),
        String(memory.content),
        String(memory.memory_type),
        s.characterId,
        Number(memory.sourceId),
        Number(memory.importance),
        JSON.stringify({ memoryId: Number(b.memoryId) }),
      );
    } else if (
      b.action === "add" &&
      Object.keys(b).every((k) =>
        ["action", "title", "description", "due", "type"].includes(k),
      ) &&
      typeof b.title === "string" &&
      b.title.trim() &&
      b.title.length <= 120 &&
      typeof b.description === "string" &&
      b.description.length <= 300 &&
      validStoryTime(b.due) &&
      ["goal", "plan", "promise", "event"].includes(String(b.type))
    ) {
      const state = readAutonomy(db, id, s.storyId, s.characterId, s.tone);
      if (state.threads.length >= 30)
        throw new MemoryWorkflowError(
          409,
          "Termine un projet avant d’en ajouter un autre.",
        );
      db.prepare(
        "INSERT INTO story_threads(story_id,title,description,thread_type,status,initiated_by_type,initiated_by_id,due_story_datetime) VALUES(?,?,?,?,'open','character',?,?)",
      ).run(
        s.storyId,
        b.title.trim(),
        b.description.trim(),
        String(b.type),
        s.characterId,
        b.due || null,
      );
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
    const result = readAutonomy(
      db,
      id,
      s.storyId,
      s.characterId,
      toneObject(
        db.prepare("SELECT tone_json FROM stories WHERE id=?").get(s.storyId)
          ?.tone_json,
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
