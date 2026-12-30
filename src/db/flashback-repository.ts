import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { openDatabase } from "./connection.ts";
import { readAutonomySettings, validStoryTime } from "../chat/autonomy.ts";
import { MemoryWorkflowError } from "../memory/memory-types.ts";
import {
  CURRENT_MEMORY_SOURCES_SQL,
  HISTORICAL_MEMORY_SQL,
  historicalMemoryParams,
} from "../memory/embeddings.ts";
import {
  activePersonalityPeriod,
  personalityIssues,
  readPersonalityTimeline,
} from "../character/personality-timeline.ts";

function currentPersonalityTimeline(db: DatabaseSync, characterId: number) {
  const row = db
    .prepare(
      "SELECT personality_json FROM current_character_core WHERE character_id=?",
    )
    .get(characterId);
  return row
    ? readPersonalityTimeline(JSON.parse(String(row.personality_json)))
    : null;
}

function scope(db: DatabaseSync, id: number) {
  const row = db
    .prepare(
      `SELECT c.id, c.story_id AS storyId,c.status,s.status AS storyStatus,s.title,s.tone_json AS tone,
    ch.id AS characterId,ch.name AS characterName,ch.status AS characterStatus,p.id AS personaId,p.name AS personaName,r.id AS relationshipId
    FROM conversations c JOIN stories s ON s.id=c.story_id JOIN story_cast sc ON sc.story_id=s.id JOIN characters ch ON ch.id=sc.character_id
    JOIN story_personas sp ON sp.story_id=s.id JOIN personas p ON p.id=sp.persona_id
    JOIN relationships r ON r.story_id=s.id AND r.character_id=ch.id AND r.persona_id=p.id
    WHERE c.id=? ORDER BY CASE WHEN sc.role='main' THEN 0 ELSE 1 END,p.is_default DESC,ch.id,p.id LIMIT 1`,
    )
    .get(id);
  if (!row) throw new MemoryWorkflowError(404, "Histoire introuvable.");
  return {
    id: Number(row.id),
    storyId: Number(row.storyId),
    title: String(row.title),
    characterId: Number(row.characterId),
    personaId: Number(row.personaId),
    relationshipId: Number(row.relationshipId),
    characterName: String(row.characterName),
    personaName: String(row.personaName),
    writable:
      row.status === "active" &&
      row.storyStatus === "active" &&
      row.characterStatus !== "archived",
    time: readAutonomySettings(JSON.parse(String(row.tone))).storyTime,
  };
}
function parentStart(db: DatabaseSync, storyId: number) {
  const time = db
    .prepare(
      "SELECT to_time FROM story_time_markers WHERE story_id=? AND kind='anchor' ORDER BY id LIMIT 1",
    )
    .get(storyId)?.to_time;
  return typeof time === "string" && validStoryTime(time) ? time : "";
}
function link(db: DatabaseSync, storyId: number) {
  return db
    .prepare("SELECT * FROM story_flashbacks WHERE story_id=?")
    .get(storyId);
}
function requireWritable(s: ReturnType<typeof scope>) {
  if (!s.writable)
    throw new MemoryWorkflowError(409, "Cette histoire est en lecture seule.");
}
function dateLocked(db: DatabaseSync, storyId: number) {
  return !!db
    .prepare(
      `SELECT 1 WHERE EXISTS(SELECT 1 FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.story_id=?) OR EXISTS(SELECT 1 FROM story_threads WHERE story_id=?) OR EXISTS(SELECT 1 FROM memory_items WHERE story_id=?) OR EXISTS(SELECT 1 FROM story_time_markers WHERE story_id=? AND kind='timeskip')`,
    )
    .get(storyId, storyId, storyId, storyId);
}
function latestSetup(db: DatabaseSync, s: ReturnType<typeof scope>) {
  const row = db
    .prepare(
      "SELECT version_number,snapshot_json FROM story_setup_versions WHERE story_id=? AND relationship_id=? ORDER BY version_number DESC LIMIT 1",
    )
    .get(s.storyId, s.relationshipId);
  return {
    version: Number(row?.version_number ?? 0),
    form: JSON.parse(String(row?.snapshot_json ?? "{}")) as Record<
      string,
      string
    >,
  };
}
function candidates(db: DatabaseSync, flashback: number, parent: number) {
  return db
    .prepare(
      `SELECT m.id,m.title,m.content,m.memory_type AS memoryType,
    (SELECT MAX(msg.narrative_time) FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id WHERE ms.memory_id=m.id) AS acquiredStoryTime,
    t.target_memory_id AS transferredId
    FROM memory_items m JOIN story_flashbacks f ON f.story_id=m.story_id AND f.conversation_id=m.source_conversation_id
    JOIN relationships r ON r.id=m.relationship_id AND r.story_id=f.story_id AND r.character_id=m.character_id AND r.persona_id=m.persona_id
    LEFT JOIN flashback_memory_transfers t ON t.source_memory_id=m.id AND t.parent_conversation_id=?
    WHERE m.source_conversation_id=? AND m.review_status IN ('approved','corrected') AND m.lifecycle_status='active' AND ${CURRENT_MEMORY_SOURCES_SQL}
    AND EXISTS(SELECT 1 FROM memory_sources ms WHERE ms.memory_id=m.id)
    AND NOT EXISTS(SELECT 1 FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id WHERE ms.memory_id=m.id AND (msg.conversation_id<>? OR msg.narrative_time IS NULL OR msg.narrative_time<f.starts_at))
    ORDER BY m.id DESC`,
    )
    .all(parent, flashback, flashback);
}
export function getFlashbacks(id: number) {
  const db = openDatabase();
  try {
    const s = scope(db, id),
      fb = link(db, s.storyId),
      root = fb ? scope(db, Number(fb.parent_conversation_id)) : s;
    const start = parentStart(db, root.storyId);
    const savedTimeline = fb
      ? readPersonalityTimeline(
          JSON.parse(String(fb.personality_timeline_json ?? "null")),
        )
      : null;
    const configuration = fb ? latestSetup(db, s) : null;
    const chapters = db
      .prepare(
        `SELECT f.conversation_id AS conversationId,f.starts_at AS startsAt,s.title,
      (SELECT COUNT(*) FROM messages m WHERE m.conversation_id=f.conversation_id) AS messageCount
      FROM story_flashbacks f JOIN stories s ON s.id=f.story_id WHERE f.parent_story_id=? ORDER BY f.starts_at,f.story_id`,
      )
      .all(root.storyId);
    const inherited = fb
      ? db
          .prepare(
            `SELECT m.id,m.title,m.content,earlier.title AS chapterTitle,
      (SELECT MAX(msg.narrative_time) FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id WHERE ms.memory_id=m.id) AS acquiredStoryTime
      FROM memory_items m JOIN stories earlier ON earlier.id=m.story_id
      WHERE ${HISTORICAL_MEMORY_SQL} ORDER BY acquiredStoryTime DESC,m.id DESC LIMIT 20`,
          )
          .all(
            ...historicalMemoryParams(
              s.storyId,
              s.characterId,
              s.personaId,
              s.time,
            ),
          )
      : [];
    return {
      parentConversationId: root.id,
      parentTitle: root.title,
      parentStart: start,
      isFlashback: !!fb,
      canCreate: !fb && s.writable && !!start,
      hasPersonalityTimeline: !!(
        savedTimeline ?? currentPersonalityTimeline(db, s.characterId)
      ),
      canEdit: !!fb && s.writable,
      dateLocked: !!fb && dateLocked(db, s.storyId),
      configuration:
        fb && configuration
          ? {
              version: configuration.version,
              form: {
                ...configuration.form,
                title: s.title,
                startsAt: String(fb.starts_at),
                characterProfile: String(fb.character_profile),
                personality: String(fb.personality),
                personaProfile: String(fb.persona_profile),
              },
              usePersonalityTimeline: !!savedTimeline,
            }
          : null,
      currentPersonalityPeriod: savedTimeline
        ? (activePersonalityPeriod(savedTimeline.personalityPeriods, s.time)
            ?.label ?? "Socle fondamental seul")
        : null,
      personalityPeriods: (
        (savedTimeline ?? currentPersonalityTimeline(db, s.characterId))
          ?.personalityPeriods ?? []
      )
        .filter((p) => p.startsAt < start)
        .map(({ startsAt, label }) => ({ startsAt, label })),
      chapters,
      memories: fb ? candidates(db, id, root.id) : [],
      inherited,
    };
  } finally {
    db.close();
  }
}
function parseFlashback(value: unknown, editing = false) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new MemoryWorkflowError(400, "Flashback invalide.");
  const body = value as Record<string, unknown>;
  const fields = [
    "title",
    "startsAt",
    "relationship",
    "initialContext",
    "location",
    "scene",
    "characterProfile",
    "personality",
    "personaProfile",
    "usePersonalityTimeline",
    ...(editing ? ["expectedVersion"] : []),
  ];
  if (Object.keys(body).some((k) => !fields.includes(k)))
    throw new MemoryWorkflowError(400, "Champ de flashback inconnu.");
  const read = (key: string, max = 2000, required = false) => {
    const v = body[key] ?? "";
    if (typeof v !== "string" || v.length > max || (required && !v.trim()))
      throw new MemoryWorkflowError(400, `Champ ${key} invalide.`);
    return v.trim();
  };
  const title = read("title", 200, true),
    startsAt = read("startsAt", 16, true),
    relationship = read("relationship", editing ? 8000 : 2000),
    initialContext = read("initialContext", editing ? 8000 : 2000),
    location = read("location", editing ? 8000 : 200),
    scene = read("scene", editing ? 8000 : 2000, true),
    characterProfile = read("characterProfile"),
    personality = read("personality"),
    personaProfile = read("personaProfile");
  if (!startsAt || !validStoryTime(startsAt))
    throw new MemoryWorkflowError(400, "Date de flashback invalide.");
  if (
    body.usePersonalityTimeline !== undefined &&
    typeof body.usePersonalityTimeline !== "boolean"
  )
    throw new MemoryWorkflowError(400, "Choix de personnalité invalide.");
  return {
    title,
    startsAt,
    relationship,
    initialContext,
    location,
    scene,
    characterProfile,
    personality,
    personaProfile,
    usePersonalityTimeline: body.usePersonalityTimeline === true,
    expectedVersion: body.expectedVersion,
  };
}
function validateNuances(
  timeline: ReturnType<typeof currentPersonalityTimeline>,
  personality: string,
  cutoff: string,
) {
  if (timeline) {
    for (const evolving of [
      "",
      ...timeline.personalityPeriods
        .filter((p) => p.startsAt < cutoff)
        .map((p) => p.personality),
    ]) {
      const issues = personalityIssues(
        timeline.fundamentalPersonality,
        [evolving, personality].filter(Boolean).join("\n"),
      );
      if (issues.length)
        throw new MemoryWorkflowError(
          400,
          `Nuances de flashback incompatibles : ${issues.join(" ; ")}.`,
        );
    }
  }
}
export function createFlashback(id: number, value: unknown) {
  const {
    title,
    startsAt,
    relationship,
    initialContext,
    location,
    scene,
    characterProfile,
    personality,
    personaProfile,
    usePersonalityTimeline,
  } = parseFlashback(value);
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    const parent = scope(db, id);
    requireWritable(parent);
    if (link(db, parent.storyId))
      throw new MemoryWorkflowError(
        409,
        "Crée les flashbacks depuis l’histoire principale.",
      );
    const cutoff = parentStart(db, parent.storyId);
    if (!cutoff || startsAt >= cutoff)
      throw new MemoryWorkflowError(
        400,
        "Le flashback doit précéder la date initiale de l’histoire principale.",
      );
    const timeline = usePersonalityTimeline
      ? currentPersonalityTimeline(db, parent.characterId)
      : null;
    if (usePersonalityTimeline && !timeline)
      throw new MemoryWorkflowError(
        400,
        "Enregistre d’abord une personnalité avec des traits fondamentaux ou des périodes.",
      );
    validateNuances(timeline, personality, cutoff);
    const storyId = Number(
      db.prepare("INSERT INTO stories(title,tone_json) VALUES(?,?)").run(
        title,
        JSON.stringify({
          simchatAutonomy: { level: "balanced", storyTime: startsAt },
        }),
      ).lastInsertRowid,
    );
    db.prepare("INSERT INTO story_cast(story_id,character_id) VALUES(?,?)").run(
      storyId,
      parent.characterId,
    );
    db.prepare(
      "INSERT INTO story_personas(story_id,persona_id) VALUES(?,?)",
    ).run(storyId, parent.personaId);
    const relation = Number(
      db
        .prepare(
          "INSERT INTO relationships(story_id,character_id,persona_id,current_label,initial_context) VALUES(?,?,?,?,?)",
        )
        .run(
          storyId,
          parent.characterId,
          parent.personaId,
          relationship,
          initialContext,
        ).lastInsertRowid,
    );
    const conversationId = Number(
      db
        .prepare("INSERT INTO conversations(story_id,title) VALUES(?,?)")
        .run(storyId, title).lastInsertRowid,
    );
    db.prepare(
      "INSERT INTO scene_state_versions(story_id,version_number,source_conversation_id,location,current_action,present_character_ids_json,created_by) VALUES(?,1,?,?,?,?,'user')",
    ).run(
      storyId,
      conversationId,
      location,
      scene,
      JSON.stringify([parent.characterId]),
    );
    db.prepare(
      "INSERT INTO story_setup_versions(story_id,relationship_id,version_number,snapshot_json,reason) VALUES(?,?,1,?,'Création du flashback')",
    ).run(
      storyId,
      relation,
      JSON.stringify({ title, relationship, initialContext, location, scene }),
    );
    db.prepare(
      "INSERT INTO story_time_markers(story_id,conversation_id,kind,to_time) VALUES(?,?,'anchor',?)",
    ).run(storyId, conversationId, startsAt);
    db.prepare(
      "INSERT INTO story_flashbacks(story_id,parent_story_id,parent_conversation_id,conversation_id,starts_at,character_name,persona_name,character_profile,personality,persona_profile,personality_timeline_json) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    ).run(
      storyId,
      parent.storyId,
      id,
      conversationId,
      startsAt,
      parent.characterName,
      parent.personaName,
      characterProfile,
      personality,
      personaProfile,
      timeline
        ? JSON.stringify({
            ...timeline,
            personalityPeriods: timeline.personalityPeriods.filter(
              (p) => p.startsAt < cutoff,
            ),
          })
        : null,
    );
    db.exec("COMMIT");
    return { conversationId };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.close();
  }
}
export function updateFlashback(id: number, value: unknown) {
  const {
    title,
    startsAt,
    relationship,
    initialContext,
    location,
    scene,
    characterProfile,
    personality,
    personaProfile,
    usePersonalityTimeline,
    expectedVersion,
  } = parseFlashback(value, true);
  if (!Number.isSafeInteger(expectedVersion) || Number(expectedVersion) < 1)
    throw new MemoryWorkflowError(400, "Version invalide.");
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    const s = scope(db, id);
    requireWritable(s);
    const fb = link(db, s.storyId);
    if (!fb)
      throw new MemoryWorkflowError(
        409,
        "Cette histoire n’est pas un flashback.",
      );
    const previous = latestSetup(db, s);
    if (previous.version !== expectedVersion)
      throw new MemoryWorkflowError(
        409,
        "Ce flashback a changé. Actualise avant d’enregistrer.",
      );
    const cutoff = parentStart(db, Number(fb.parent_story_id));
    if (!cutoff || startsAt >= cutoff)
      throw new MemoryWorkflowError(
        400,
        "Le flashback doit précéder la date initiale de l’histoire principale.",
      );
    const changeDate = startsAt !== fb.starts_at;
    const locked = dateLocked(db, s.storyId);
    if (changeDate && locked)
      throw new MemoryWorkflowError(
        409,
        "La date de départ est protégée après les premiers échanges, souvenirs ou événements.",
      );
    const frozen = readPersonalityTimeline(
      JSON.parse(String(fb.personality_timeline_json ?? "null")),
    );
    const timeline = usePersonalityTimeline
      ? (frozen ?? currentPersonalityTimeline(db, s.characterId))
      : null;
    if (usePersonalityTimeline && !timeline)
      throw new MemoryWorkflowError(
        400,
        "Enregistre d’abord une personnalité avec des traits fondamentaux ou des périodes.",
      );
    validateNuances(timeline, personality, cutoff);
    const snapshot = timeline
      ? JSON.stringify({
          ...timeline,
          personalityPeriods: timeline.personalityPeriods.filter(
            (p) => p.startsAt < cutoff,
          ),
        })
      : null;
    db.prepare(
      "UPDATE story_flashbacks SET starts_at=?,character_profile=?,personality=?,persona_profile=?,personality_timeline_json=? WHERE story_id=?",
    ).run(
      startsAt,
      characterProfile,
      personality,
      personaProfile,
      snapshot,
      s.storyId,
    );
    db.prepare(
      "UPDATE stories SET title=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
    ).run(title, s.storyId);
    db.prepare("UPDATE conversations SET title=? WHERE id=?").run(title, id);
    db.prepare(
      "UPDATE relationships SET current_label=?,initial_context=? WHERE id=?",
    ).run(relationship, initialContext, s.relationshipId);
    db.prepare(
      "INSERT INTO story_setup_versions(story_id,relationship_id,version_number,snapshot_json,reason) VALUES(?,?,?,?,?)",
    ).run(
      s.storyId,
      s.relationshipId,
      previous.version + 1,
      JSON.stringify({ title, relationship, initialContext, location, scene }),
      "Modification du flashback",
    );
    // Before play, keep the initial scene and clock in sync. After play, the current scene and dated evidence are untouched.
    if (!locked) {
      const current = db
        .prepare(
          "SELECT * FROM scene_state_versions WHERE story_id=? ORDER BY version_number DESC LIMIT 1",
        )
        .get(s.storyId);
      if (
        current &&
        (Number(current.version_number) === 1 ||
          (current.location === previous.form.location &&
            current.current_action === previous.form.scene)) &&
        (location !== current.location || scene !== current.current_action)
      ) {
        db.prepare(
          "INSERT INTO scene_state_versions(story_id,version_number,previous_version_id,source_conversation_id,location,story_datetime,present_character_ids_json,current_action,atmosphere,open_question,state_json,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,'user')",
        ).run(
          s.storyId,
          Number(current.version_number) + 1,
          current.id!,
          id,
          location,
          current.story_datetime ?? null,
          current.present_character_ids_json!,
          scene,
          current.atmosphere!,
          current.open_question!,
          current.state_json!,
        );
      }
    }
    if (changeDate) {
      db.prepare(
        "UPDATE story_time_markers SET to_time=? WHERE story_id=? AND kind='anchor'",
      ).run(startsAt, s.storyId);
      db.prepare(
        "UPDATE stories SET tone_json=json_set(tone_json,'$.simchatAutonomy.storyTime',?) WHERE id=?",
      ).run(startsAt, s.storyId);
    }
    db.exec("COMMIT");
    return { conversationId: id };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.close();
  }
}
export function transferFlashbackMemory(id: number, memoryId: number) {
  return transferFlashbackMemories(id, [memoryId]).memories[0];
}
export function transferFlashbackMemories(id: number, memoryIds: unknown) {
  if (
    !Array.isArray(memoryIds) ||
    memoryIds.length < 1 ||
    memoryIds.length > 50 ||
    memoryIds.some((n) => !Number.isSafeInteger(n) || n < 1) ||
    new Set(memoryIds).size !== memoryIds.length
  )
    throw new MemoryWorkflowError(
      400,
      "Sélectionne 1 à 50 souvenirs distincts.",
    );
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    const flash = scope(db, id),
      fb = link(db, flash.storyId);
    if (!fb)
      throw new MemoryWorkflowError(
        409,
        "Cette conversation n’est pas un flashback.",
      );
    const parent = scope(db, Number(fb.parent_conversation_id));
    requireWritable(parent);
    if (
      flash.characterId !== parent.characterId ||
      flash.personaId !== parent.personaId
    )
      throw new MemoryWorkflowError(
        409,
        "Les protagonistes de ces histoires ne correspondent plus.",
      );
    const available = new Map(
      candidates(db, id, parent.id).map((m) => [m.id, m]),
    );
    const cutoff = parentStart(db, parent.storyId);
    const memories = memoryIds.map((memoryId: number) => {
      const candidate = available.get(memoryId);
      if (
        !candidate ||
        !cutoff ||
        typeof candidate.acquiredStoryTime !== "string" ||
        candidate.acquiredStoryTime >= cutoff
      )
        throw new MemoryWorkflowError(
          409,
          "Ce souvenir ne peut pas être transféré : il doit être validé et intégralement daté avant le présent.",
        );
      if (candidate.transferredId !== null) {
        return {
          memoryId: Number(candidate.transferredId),
          alreadyTransferred: true,
        };
      }
      const key = createHash("sha256")
        .update(`flashback:${memoryId}:${parent.id}`)
        .digest("hex");
      const target = Number(
        db
          .prepare(
            `INSERT INTO memory_items(story_id,character_id,persona_id,relationship_id,memory_type,scope,title,content,keywords,event_datetime,importance,emotional_weight,confidence,source_conversation_id,proposal_key,review_status)
      SELECT ?,?,?,?,memory_type,scope,title,content,keywords,event_datetime,importance,emotional_weight,confidence,?,?,'proposed' FROM memory_items WHERE id=?`,
          )
          .run(
            parent.storyId,
            parent.characterId,
            parent.personaId,
            parent.relationshipId,
            parent.id,
            key,
            memoryId,
          ).lastInsertRowid,
      );
      db.prepare(
        "INSERT INTO memory_sources(memory_id,message_id,source_excerpt) SELECT ?,message_id,source_excerpt FROM memory_sources WHERE memory_id=?",
      ).run(target, memoryId);
      db.prepare(
        "INSERT INTO flashback_memory_transfers(source_memory_id,target_memory_id,parent_conversation_id) VALUES(?,?,?)",
      ).run(memoryId, target, parent.id);
      return { memoryId: target, alreadyTransferred: false };
    });
    db.exec("COMMIT");
    return {
      memories,
      createdCount: memories.filter((m) => !m.alreadyTransferred).length,
      duplicateCount: memories.filter((m) => m.alreadyTransferred).length,
    };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.close();
  }
}
