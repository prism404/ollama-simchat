import { readPersonaProfile } from "../persona/persona-profile.ts";
import { openDatabase } from "./connection.ts";
import {
  MemoryWorkflowError,
  parsePositiveId,
} from "../memory/memory-types.ts";
import type { DatabaseSync } from "node:sqlite";
import { validStoryTime } from "../chat/autonomy.ts";
import {
  PERSONALITY_TEXT_LIMIT,
  splitPersonality,
  traitConflicts,
} from "../character/personality.ts";
import {
  MAX_PERSONALITY_PERIODS,
  personalityIssues,
  readPersonalityTimeline,
  validPersonalityPeriod,
  type PersonalityTimeline,
} from "../character/personality-timeline.ts";

export type CharacterForm = {
  fundamentalPersonality?: string;
  personalityPeriods?: PersonalityTimeline["personalityPeriods"];
  examples?: { situation: string; user: string; reply: string }[];
  gender?: string;
  appearance?: string;
  name: string;
  pronouns: string;
  description: string;
  personality: string;
  values: string;
  motivations: string;
  tone: string;
  humor: string;
  responseLength: string;
  boundaries: string;
  exampleSituation: string;
  exampleUser: string;
  exampleReply: string;
};
const fields = [
  "name",
  "pronouns",
  "description",
  "personality",
  "values",
  "motivations",
  "tone",
  "humor",
  "responseLength",
  "boundaries",
  "exampleSituation",
  "exampleUser",
  "exampleReply",
] as const;
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new MemoryWorkflowError(400, "Objet JSON attendu.");
  return value as Record<string, unknown>;
}
function text(
  body: Record<string, unknown>,
  field: string,
  required = false,
  max = 8000,
) {
  const value = body[field];
  if (value === undefined && !required) return "";
  if (
    typeof value !== "string" ||
    value.length > max ||
    (required && !value.trim())
  )
    throw new MemoryWorkflowError(
      400,
      `Champ ${field} invalide${required ? " ou manquant" : ""}.`,
    );
  return value.trim();
}
function parseForm(value: unknown): CharacterForm {
  const body = object(value);
  if (
    Object.keys(body).some(
      (key) =>
        !(fields as readonly string[]).includes(key) &&
        ![
          "gender",
          "appearance",
          "examples",
          "fundamentalPersonality",
          "personalityPeriods",
        ].includes(key),
    )
  )
    throw new MemoryWorkflowError(400, "Champ de personnage inconnu.");
  const form = Object.fromEntries(
    fields.map((key) => [
      key,
      text(
        body,
        key,
        key === "name",
        key === "name"
          ? 100
          : key === "personality"
            ? PERSONALITY_TEXT_LIMIT
            : 8000,
      ),
    ]),
  ) as unknown as CharacterForm;
  const conflicts = traitConflicts(
    splitPersonality(lines(form.personality).join("\n")).selected,
  );
  if (conflicts.length)
    throw new MemoryWorkflowError(
      400,
      `Traits incompatibles : ${conflicts.join(" ; ")}. Retire un trait de chaque paire.`,
    );
  if (
    body.fundamentalPersonality !== undefined ||
    body.personalityPeriods !== undefined
  ) {
    form.fundamentalPersonality = text(
      body,
      "fundamentalPersonality",
      false,
      PERSONALITY_TEXT_LIMIT,
    );
    if (
      !Array.isArray(body.personalityPeriods) ||
      body.personalityPeriods.length > MAX_PERSONALITY_PERIODS
    )
      throw new MemoryWorkflowError(
        400,
        "Périodes de personnalité invalides (30 maximum).",
      );
    form.personalityPeriods = body.personalityPeriods
      .map((raw) => {
        const period = object(raw);
        if (
          Object.keys(period).some(
            (k) => !["startsAt", "label", "personality"].includes(k),
          )
        )
          throw new MemoryWorkflowError(400, "Champ de période inconnu.");
        const parsed = {
          startsAt: text(period, "startsAt", true, 16),
          label: text(period, "label", true, 100),
          personality: text(
            period,
            "personality",
            false,
            PERSONALITY_TEXT_LIMIT,
          ),
        };
        if (!validPersonalityPeriod(parsed))
          throw new MemoryWorkflowError(
            400,
            "Date fictive de personnalité invalide.",
          );
        return parsed;
      })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    if (
      new Set(form.personalityPeriods.map((p) => p.startsAt)).size !==
      form.personalityPeriods.length
    )
      throw new MemoryWorkflowError(
        400,
        "Une seule période peut commencer à une date donnée.",
      );
  }
  const examples = [form.exampleSituation, form.exampleUser, form.exampleReply];
  if (examples.some(Boolean) && !examples.every(Boolean))
    throw new MemoryWorkflowError(
      400,
      "Renseigne les trois champs de l’exemple ou laisse-les tous vides.",
    );
  if (body.gender !== undefined) {
    if (
      !["", "homme", "femme"].includes(String(body.gender)) ||
      typeof body.gender !== "string"
    )
      throw new MemoryWorkflowError(400, "Choisis homme ou femme.");
    form.gender = body.gender;
    form.pronouns =
      body.gender === "homme"
        ? "il"
        : body.gender === "femme"
          ? "elle"
          : form.pronouns;
  }
  if (body.appearance !== undefined) form.appearance = text(body, "appearance");
  if (body.examples !== undefined) {
    if (!Array.isArray(body.examples) || body.examples.length > 12)
      throw new MemoryWorkflowError(400, "Maximum 12 exemples.");
    form.examples = body.examples.map((item) => {
      const example = object(item);
      if (
        Object.keys(example).some(
          (key) => !["situation", "user", "reply"].includes(key),
        )
      )
        throw new MemoryWorkflowError(400, "Champ d’exemple inconnu.");
      return {
        situation: text(example, "situation", true, 2000),
        user: text(example, "user", true, 2000),
        reply: text(example, "reply", true, 2000),
      };
    });
  }
  return form;
}
function json(value: unknown): Record<string, unknown> {
  if (typeof value !== "string") return {};
  try {
    const result = JSON.parse(value);
    return result && typeof result === "object" && !Array.isArray(result)
      ? result
      : {};
  } catch {
    return {};
  }
}
const lines = (value: string) =>
  value
    .split(/\n|,/)
    .map((v) => v.trim())
    .filter(Boolean);
const read = (value: unknown): string =>
  typeof value === "string" ? value : "";
function listText(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((v) => typeof v === "string").join("\n")
      : "";
  } catch {
    return "";
  }
}
function requireCore(db: DatabaseSync, id: number) {
  parsePositiveId(String(id));
  const core = db
    .prepare(
      "SELECT core.* FROM current_character_core core JOIN characters c ON c.id = core.character_id WHERE core.character_id = ? AND c.status != 'archived'",
    )
    .get(id);
  if (!core)
    throw new MemoryWorkflowError(
      404,
      "Personnage introuvable ou fiche non validée.",
    );
  return core;
}
export function listCharacters(archived = false) {
  const db = openDatabase();
  try {
    return db
      .prepare(
        `WITH owned AS (
          SELECT conv.*, (SELECT member.character_id FROM story_cast member
            JOIN current_character_core core ON core.character_id = member.character_id
            WHERE member.story_id = conv.story_id ORDER BY CASE WHEN member.role = 'main' THEN 0 ELSE 1 END, member.character_id LIMIT 1) AS character_id
          FROM conversations conv
        ), latest AS (
          SELECT msg.*, owned.character_id AS owner_id,
            ROW_NUMBER() OVER (PARTITION BY owned.character_id ORDER BY msg.sent_at DESC, msg.id DESC) AS position
          FROM messages msg JOIN owned ON owned.id = msg.conversation_id
          WHERE NOT EXISTS (SELECT 1 FROM messages correction WHERE correction.supersedes_message_id = msg.id)
        )
        SELECT c.id, c.name, c.avatar_path AS avatarUrl, c.avatar_crop_json AS avatarCrop, v.version_number AS version, v.identity_json AS identity,
          latest.content AS lastMessage, latest.sender_type AS lastSenderType, latest.sent_at AS lastMessageAt,
          COALESCE(latest.conversation_id, (SELECT id FROM owned WHERE character_id = c.id ORDER BY started_at DESC, id DESC LIMIT 1)) AS lastConversationId
        FROM characters c JOIN current_character_core v ON v.character_id = c.id
        LEFT JOIN latest ON latest.owner_id = c.id AND latest.position = 1
        WHERE c.status ${archived ? "=" : "!="} 'archived' ORDER BY latest.sent_at DESC, latest.id DESC, c.id DESC`,
      )
      .all()
      .map((row) => ({
        id: row.id,
        name: row.name,
        avatarCrop: json(row.avatarCrop),
        avatarUrl:
          typeof row.avatarUrl === "string" &&
          /^\/api\/character-images\/\d+$/.test(row.avatarUrl)
            ? row.avatarUrl
            : null,
        lastMessage:
          typeof row.lastMessage === "string" ? row.lastMessage : null,
        lastSenderType: row.lastSenderType,
        lastMessageAt: row.lastMessageAt,
        lastConversationId: row.lastConversationId,
        version: row.version,
        description: read(json(row.identity).description),
      }));
  } finally {
    db.close();
  }
}
export function getCharacter(id: number, version?: number) {
  const db = openDatabase();
  try {
    const current = requireCore(db, id);
    if (version !== undefined) parsePositiveId(String(version));
    const core =
      version === undefined
        ? current
        : db
            .prepare(
              `SELECT core.*, c.name FROM character_core_versions core JOIN characters c ON c.id=core.character_id
       WHERE core.character_id=? AND core.version_number=? AND core.review_status IN ('approved','corrected')`,
            )
            .get(id, version);
    if (!core) throw new MemoryWorkflowError(404, "Version introuvable.");
    const identity = json(core.identity_json),
      personality = json(core.personality_json),
      speech = json(core.speech_style_json);
    const storedExamples = db
      .prepare(
        `SELECT * FROM character_dialogue_examples WHERE character_id = ?
      AND (core_version_id = ? OR (core_version_id IS NULL AND ? = 1)) ORDER BY priority DESC, id ASC`,
      )
      .all(id, core.id!, core.version_number!);
    const example = storedExamples[0];
    const form: CharacterForm = {
      ...readPersonalityTimeline(personality),
      gender:
        read(identity.gender) ||
        (/^il$/i.test(read(identity.pronouns))
          ? "homme"
          : /^elle$/i.test(read(identity.pronouns))
            ? "femme"
            : ""),
      appearance: read(json(core.appearance_json).description),
      examples: storedExamples.map((row) => ({
        situation: read(row.situation_description),
        user: read(row.user_message),
        reply: read(row.ideal_response),
      })),
      name: read(identity.name) || read(core.name),
      pronouns: read(identity.pronouns),
      description: read(identity.description),
      personality: Array.isArray(personality.traits)
        ? personality.traits.filter((v) => typeof v === "string").join("\n")
        : read(personality.description),
      values: listText(core.values_json),
      motivations: listText(core.motivations_json),
      boundaries: listText(core.boundaries_json),
      tone: read(speech.tone) || read(speech.register),
      humor: read(speech.humor),
      responseLength: read(speech.responseLength),
      exampleSituation: read(example?.situation_description),
      exampleUser: read(example?.user_message),
      exampleReply: read(example?.ideal_response),
    };
    return {
      id,
      version: Number(core.version_number),
      form,
      versions: db
        .prepare(
          `SELECT version_number AS version, created_at AS createdAt, change_reason AS reason,
      identity_json AS identity FROM character_core_versions WHERE character_id = ? ORDER BY version_number DESC`,
        )
        .all(id)
        .map((row) => ({
          version: row.version,
          createdAt: row.createdAt,
          reason: row.reason,
          name: read(json(row.identity).name) || read(core.name),
        })),
    };
  } finally {
    db.close();
  }
}
export function saveCharacter(value: unknown, id?: number) {
  const form = parseForm(value);
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    const previous = id === undefined ? undefined : requireCore(db, id);
    const timeline =
      form.fundamentalPersonality !== undefined &&
      form.personalityPeriods !== undefined
        ? {
            fundamentalPersonality: form.fundamentalPersonality,
            personalityPeriods: form.personalityPeriods,
          }
        : readPersonalityTimeline(json(previous?.personality_json));
    if (timeline) {
      for (const [label, evolving] of [
        ["Sans date", form.personality],
        ...timeline.personalityPeriods.map((p) => [p.label, p.personality]),
      ]) {
        const issues = personalityIssues(
          timeline.fundamentalPersonality,
          evolving,
        );
        if (issues.length)
          throw new MemoryWorkflowError(
            400,
            `Personnalité « ${label} » : ${issues.join(" ; ")}.`,
          );
      }
    }
    const characterId =
      id ??
      Number(
        db
          .prepare(
            "INSERT INTO characters(name, short_label, status) VALUES (?, ?, 'active')",
          )
          .run(form.name, form.description.slice(0, 120)).lastInsertRowid,
      );
    if (id !== undefined)
      db.prepare(
        "UPDATE characters SET name = ?, short_label = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      ).run(form.name, form.description.slice(0, 120), id);
    const version = Number(
      db
        .prepare(
          "SELECT COALESCE(MAX(version_number), 0) + 1 AS version FROM character_core_versions WHERE character_id = ?",
        )
        .get(characterId)?.version,
    );
    const coreFields = {
      identity_json: JSON.stringify({
        ...json(previous?.identity_json),
        name: form.name,
        gender: form.gender ?? read(json(previous?.identity_json).gender),
        pronouns: form.pronouns,
        description: form.description,
      }),
      appearance_json:
        form.appearance === undefined
          ? (previous?.appearance_json ?? "{}")
          : JSON.stringify({
              ...json(previous?.appearance_json),
              description: form.appearance,
            }),
      biography_json: previous?.biography_json ?? "{}",
      personality_json: JSON.stringify({
        ...json(previous?.personality_json),
        ...timeline,
        traits: lines(form.personality),
      }),
      values_json: JSON.stringify(lines(form.values)),
      motivations_json: JSON.stringify(lines(form.motivations)),
      fears_json: previous?.fears_json ?? "[]",
      flaws_json: previous?.flaws_json ?? "[]",
      boundaries_json: JSON.stringify(lines(form.boundaries)),
      speech_style_json: JSON.stringify({
        ...json(previous?.speech_style_json),
        tone: form.tone,
        humor: form.humor,
        responseLength: form.responseLength,
      }),
      behavior_rules_json: previous?.behavior_rules_json ?? "[]",
      immutable_facts_json: previous?.immutable_facts_json ?? "[]",
    };
    const coreId = db
      .prepare(
        `INSERT INTO character_core_versions(character_id, version_number, ${Object.keys(coreFields).join(",")}, change_reason, created_by, review_status, reviewed_at)
      VALUES (?, ?, ${Object.keys(coreFields)
        .map(() => "?")
        .join(",")}, ?, 'user', 'approved', CURRENT_TIMESTAMP)`,
      )
      .run(
        characterId,
        version,
        ...Object.values(coreFields),
        previous
          ? "Modification manuelle de la fiche"
          : "Création manuelle de la fiche",
      ).lastInsertRowid;
    const examples =
      form.examples ??
      (form.exampleReply
        ? [
            {
              situation: form.exampleSituation,
              user: form.exampleUser,
              reply: form.exampleReply,
            },
          ]
        : []);
    for (const example of examples) {
      db.prepare(
        `INSERT INTO character_dialogue_examples(character_id, core_version_id, situation_key, situation_description, user_message, ideal_response, response_strategy)
        VALUES (?, ?, 'manual_example', ?, ?, ?, ?)`,
      ).run(
        characterId,
        coreId,
        example.situation,
        example.user,
        example.reply,
        "Respecter le style sans traiter cet exemple fictif comme un souvenir.",
      );
    }
    db.exec("COMMIT");
    return { id: characterId, version };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.close();
  }
}
export function listPersonas() {
  const db = openDatabase();
  try {
    return db
      .prepare(
        "SELECT id, name, pronouns, description, avatar_path, avatar_crop_json, preferences_json, is_default AS isDefault FROM personas ORDER BY is_default DESC, id ASC",
      )
      .all()
      .map((row) => ({
        id: row.id,
        name: row.name,
        pronouns: row.pronouns,
        description: row.description,
        avatarUrl:
          typeof row.avatar_path === "string" &&
          /^\/api\/persona-images\/\d+$/.test(row.avatar_path)
            ? row.avatar_path
            : null,
        avatarCrop: json(row.avatar_crop_json),
        isDefault: row.isDefault,
        profile: readPersonaProfile(json(row.preferences_json).profile),
      }));
  } finally {
    db.close();
  }
}
export function startStory(characterId: number, value: unknown) {
  const body = object(value);
  const allowed = [
    "title",
    "personaId",
    "personaName",
    "personaDescription",
    "relationship",
    "initialContext",
    "location",
    "scene",
    "storyTime",
  ];
  if (Object.keys(body).some((key) => !allowed.includes(key)))
    throw new MemoryWorkflowError(400, "Champ d’histoire inconnu.");
  const title = text(body, "title", true, 200),
    relationship = text(body, "relationship"),
    initialContext = text(body, "initialContext"),
    location = text(body, "location"),
    scene = text(body, "scene");
  const personaName = text(body, "personaName", false, 100);
  const storyTime = body.storyTime ?? "";
  if (!validStoryTime(storyTime))
    throw new MemoryWorkflowError(400, "Date et heure fictives invalides.");
  const personaDescription = text(body, "personaDescription", false, 8000);
  const personaId = body.personaId;
  if (
    personaId !== undefined &&
    (typeof personaId !== "number" ||
      !Number.isSafeInteger(personaId) ||
      personaId <= 0)
  )
    throw new MemoryWorkflowError(400, "Persona invalide.");
  if (
    (personaId !== undefined && (personaName || personaDescription)) ||
    (personaId === undefined && !personaName)
  )
    throw new MemoryWorkflowError(
      400,
      "Choisis un persona existant ou renseigne son nom.",
    );
  const db = openDatabase();
  try {
    db.exec("BEGIN IMMEDIATE");
    requireCore(db, characterId);
    if (
      personaId !== undefined &&
      !db.prepare("SELECT id FROM personas WHERE id = ?").get(personaId)
    )
      throw new MemoryWorkflowError(404, "Persona introuvable.");
    const selectedPersona =
      personaId ??
      Number(
        db
          .prepare("INSERT INTO personas(name,description) VALUES (?,?)")
          .run(personaName, personaDescription).lastInsertRowid,
      );
    const storyId = Number(
      db.prepare("INSERT INTO stories(title,tone_json) VALUES (?,?)").run(
        title,
        storyTime
          ? JSON.stringify({
              simchatAutonomy: { level: "balanced", storyTime },
            })
          : "{}",
      ).lastInsertRowid,
    );
    db.prepare(
      "INSERT INTO story_cast(story_id, character_id) VALUES (?, ?)",
    ).run(storyId, characterId);
    db.prepare(
      "INSERT INTO story_personas(story_id, persona_id) VALUES (?, ?)",
    ).run(storyId, selectedPersona);
    const relationId = db
      .prepare(
        "INSERT INTO relationships(story_id, character_id, persona_id, current_label, initial_context) VALUES (?, ?, ?, ?, ?)",
      )
      .run(
        storyId,
        characterId,
        selectedPersona,
        relationship,
        initialContext,
      ).lastInsertRowid;
    const conversationId = Number(
      db
        .prepare("INSERT INTO conversations(story_id, title) VALUES (?, ?)")
        .run(storyId, title).lastInsertRowid,
    );
    if (storyTime)
      db.prepare(
        "INSERT INTO story_time_markers(story_id,conversation_id,kind,to_time) VALUES(?,?,'anchor',?)",
      ).run(storyId, conversationId, storyTime);
    db.prepare(
      `INSERT INTO scene_state_versions(story_id, version_number, source_conversation_id, location, current_action, present_character_ids_json, created_by)
      VALUES (?, 1, ?, ?, ?, ?, 'user')`,
    ).run(
      storyId,
      conversationId,
      location,
      scene,
      JSON.stringify([characterId]),
    );
    db.prepare(
      "INSERT INTO story_setup_versions(story_id,relationship_id,version_number,snapshot_json,reason) VALUES(?,?,1,?,'Création de l’histoire')",
    ).run(
      storyId,
      relationId,
      JSON.stringify({ title, relationship, initialContext, location, scene }),
    );
    db.exec("COMMIT");
    return { storyId, conversationId, relationshipId: Number(relationId) };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    db.close();
  }
}
