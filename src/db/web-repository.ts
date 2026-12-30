import { openDatabase } from "./connection.ts";
import { MemoryWorkflowError } from "../memory/memory-types.ts";

export function listConversations() {
  const db = openDatabase();
  try {
    return db
      .prepare(
        `WITH owned AS (
        SELECT c.*, (SELECT member.character_id FROM story_cast AS member
          JOIN current_character_core core ON core.character_id = member.character_id
          WHERE member.story_id = c.story_id
          ORDER BY CASE WHEN member.role = 'main' THEN 0 ELSE 1 END,
            member.character_id ASC LIMIT 1) AS characterId
        FROM conversations c
      )
      SELECT c.id, c.title, c.status, c.characterId, COALESCE(f.character_name,character.name) AS characterName, f.parent_conversation_id AS parentConversationId,
        s.title AS storyTitle, CASE WHEN json_valid(s.tone_json) THEN json_extract(s.tone_json,'$.simchatAutonomy.storyTime') END AS storyTime, COALESCE(f.persona_name,persona.name) AS personaName, persona.avatar_path AS personaAvatarUrl, persona.avatar_crop_json AS personaAvatarCrop FROM owned c
      JOIN stories s ON s.id = c.story_id
      LEFT JOIN story_flashbacks f ON f.story_id=c.story_id
      LEFT JOIN characters character ON character.id = c.characterId
      LEFT JOIN personas persona ON persona.id=(SELECT p.id FROM story_personas sp JOIN personas p ON p.id=sp.persona_id WHERE sp.story_id=c.story_id ORDER BY p.is_default DESC,p.id ASC LIMIT 1)
      WHERE character.status IS NULL OR character.status != 'archived'
      ORDER BY c.started_at DESC, c.id DESC`,
      )
      .all()
      .map((row) => ({
        ...row,
        personaAvatarUrl:
          typeof row.personaAvatarUrl === "string" &&
          /^\/api\/persona-images\/\d+$/.test(row.personaAvatarUrl)
            ? row.personaAvatarUrl
            : null,
        personaAvatarCrop: parseCrop(row.personaAvatarCrop),
      }));
  } finally {
    db.close();
  }
}

export function listConversationMessagePage(
  conversationId: number,
  limit = 50,
  beforeSequence?: number,
) {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (beforeSequence !== undefined &&
      (!Number.isSafeInteger(beforeSequence) || beforeSequence < 1))
  )
    throw new MemoryWorkflowError(400, "Pagination invalide.");
  const db = openDatabase();
  try {
    if (
      !db
        .prepare("SELECT id FROM conversations WHERE id = ?")
        .get(conversationId)
    ) {
      throw new MemoryWorkflowError(404, "Conversation introuvable.");
    }
    const rows = db
      .prepare(
        `SELECT m.id, m.sender_type AS senderType, m.content,
      m.sequence_number AS sequenceNumber, m.narrative_time AS narrativeTime,
      (SELECT contact_key FROM phone_exchanges WHERE trace_message_id=m.id) AS phoneContactKey,
      CASE WHEN m.sender_type='persona' THEN COALESCE(f.persona_name,p.name) WHEN m.sender_type='character' THEN COALESCE(f.character_name,c.name) WHEN json_valid(m.metadata_json) AND json_extract(m.metadata_json,'$.kind')='secondary_dialogue' THEN json_extract(m.metadata_json,'$.authorName') END AS authorName,
      CASE WHEN m.sender_type='persona' THEN p.avatar_path WHEN m.sender_type='character' THEN c.avatar_path END AS avatarUrl,
      CASE WHEN m.sender_type='persona' THEN p.avatar_crop_json WHEN m.sender_type='character' THEN c.avatar_crop_json END AS avatarCrop
      FROM messages m LEFT JOIN personas p ON p.id=m.persona_id LEFT JOIN characters c ON c.id=m.character_id
      LEFT JOIN story_flashbacks f ON f.conversation_id=m.conversation_id
      WHERE m.conversation_id = ? AND (? IS NULL OR m.sequence_number < ?) AND NOT EXISTS (
        SELECT 1 FROM messages correction WHERE correction.supersedes_message_id = m.id)
      ORDER BY m.sequence_number DESC, m.id DESC LIMIT ?`,
      )
      .all(
        conversationId,
        beforeSequence ?? null,
        beforeSequence ?? null,
        limit + 1,
      )
      .map((row) => ({
        ...row,
        sequenceNumber: Number(row.sequenceNumber),
        phoneContactKey:
          typeof row.phoneContactKey === "string" ? row.phoneContactKey : null,
        authorName: typeof row.authorName === "string" ? row.authorName : null,
        content: String(row.content),
        avatarUrl:
          typeof row.avatarUrl === "string" &&
          /^\/api\/(?:character|persona)-images\/\d+$/.test(row.avatarUrl)
            ? row.avatarUrl
            : null,
        avatarCrop: parseCrop(row.avatarCrop),
      }));
    const hasMore = rows.length > limit;
    const messages = rows.slice(0, limit).reverse();
    return {
      messages,
      hasMore,
      nextBeforeSequence: hasMore ? Number(messages[0]?.sequenceNumber) : null,
    };
  } finally {
    db.close();
  }
}

export function listConversationMessages(conversationId: number) {
  return listConversationMessagePage(conversationId).messages;
}

function parseCrop(value: unknown) {
  try {
    const crop = JSON.parse(String(value));
    if (
      crop &&
      [crop.x, crop.y, crop.zoom].every(
        (v) => typeof v === "number" && Number.isFinite(v),
      ) &&
      crop.x >= 0 &&
      crop.x <= 100 &&
      crop.y >= 0 &&
      crop.y <= 100 &&
      crop.zoom >= 1 &&
      crop.zoom <= 3
    )
      return crop;
    return { x: 50, y: 50, zoom: 1 };
  } catch {
    return { x: 50, y: 50, zoom: 1 };
  }
}
