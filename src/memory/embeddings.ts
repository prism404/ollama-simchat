import { createHash } from "node:crypto";
import { openDatabase } from "../db/connection.ts";
import { managedChat } from "../ollama/model-manager.ts";
import type { ConversationContext } from "../db/chat-repository.ts";
import { MemoryWorkflowError } from "./memory-types.ts";

export const EMBEDDING_MODEL = "bge-m3:latest";
export const CURRENT_MEMORY_SOURCES_SQL = `NOT EXISTS (
 SELECT 1 FROM memory_sources ms JOIN messages correction ON correction.supersedes_message_id=ms.message_id
 WHERE ms.memory_id=m.id
) AND NOT EXISTS (
 SELECT 1 FROM flashback_memory_transfers t JOIN memory_items original ON original.id=t.source_memory_id
 WHERE t.target_memory_id=m.id AND (original.review_status NOT IN ('approved','corrected') OR original.lifecycle_status<>'active')
)`;
export const MEMORY_SCOPE_SQL = `m.lifecycle_status='active'
 AND ${CURRENT_MEMORY_SOURCES_SQL}
 AND ((m.scope='global_character' AND m.character_id=?) OR (m.scope='story' AND m.story_id=?) OR (m.scope='relationship' AND m.relationship_id=?) OR (m.scope='persona' AND m.persona_id=?))
 AND (m.story_id IS NULL OR m.story_id=?) AND (m.character_id IS NULL OR m.character_id=?) AND (m.persona_id IS NULL OR m.persona_id=?) AND (m.relationship_id IS NULL OR m.relationship_id=?)`;
// Acquisition and event dates are different: a promise for next week can be
// known today. Every source must be at or before the narrative cutoff.
export const MEMORY_TIME_SQL = `(?='' OR NOT EXISTS (
 SELECT 1 FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id
 WHERE ms.memory_id=m.id AND msg.narrative_time>?
))`;
export const ELIGIBLE_MEMORY_SQL = `m.review_status IN ('approved','corrected') AND ${MEMORY_SCOPE_SQL} AND ${MEMORY_TIME_SQL}`;
// Only original memories from an earlier chapter of the SAME narrative,
// for the same protagonists, with every source strictly before the current clock.
// Shared by lexical retrieval, vector retrieval and the read-only timeline UI.
export const HISTORICAL_MEMORY_SQL = `m.review_status IN ('approved','corrected')
 AND m.lifecycle_status='active' AND ${CURRENT_MEMORY_SOURCES_SQL}
 AND m.scope IN ('story','relationship','persona')
 AND EXISTS (
   SELECT 1 FROM story_flashbacks current
   JOIN story_flashbacks earlier ON earlier.parent_story_id=current.parent_story_id
     AND earlier.parent_conversation_id=current.parent_conversation_id
     AND earlier.starts_at<current.starts_at
   JOIN relationships r ON r.story_id=earlier.story_id
     AND r.character_id=m.character_id AND r.persona_id=m.persona_id
   WHERE current.story_id=? AND earlier.story_id=m.story_id
     AND earlier.conversation_id=m.source_conversation_id
     AND r.id=m.relationship_id AND m.character_id=? AND m.persona_id=?
     AND EXISTS (SELECT 1 FROM memory_sources ms WHERE ms.memory_id=m.id)
     AND NOT EXISTS (
       SELECT 1 FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id
       WHERE ms.memory_id=m.id AND (
         msg.conversation_id<>earlier.conversation_id OR msg.narrative_time IS NULL
         OR msg.narrative_time<earlier.starts_at OR msg.narrative_time>=?
       )
     )
 )`;
const OWN_FLASHBACK_SQL = `m.story_id=? AND m.source_conversation_id=?
 AND EXISTS (SELECT 1 FROM memory_sources ms WHERE ms.memory_id=m.id)
 AND NOT EXISTS (SELECT 1 FROM memory_sources ms JOIN messages msg ON msg.id=ms.message_id
 WHERE ms.memory_id=m.id AND (msg.conversation_id<>? OR msg.narrative_time IS NULL))`;
export function eligibleMemorySql(ctx: ConversationContext) {
  return ctx.isFlashback
    ? `((${ELIGIBLE_MEMORY_SQL} AND ${OWN_FLASHBACK_SQL}) OR (${HISTORICAL_MEMORY_SQL}))`
    : ELIGIBLE_MEMORY_SQL;
}
export function historicalMemoryParams(
  storyId: number,
  characterId: number,
  personaId: number,
  time: string,
) {
  return [storyId, characterId, personaId, time];
}
export function memoryScopeParams(ctx: ConversationContext) {
  return [
    ctx.character.id,
    ctx.story.id,
    ctx.relationship.id,
    ctx.persona.id,
    ctx.story.id,
    ctx.character.id,
    ctx.persona.id,
    ctx.relationship.id,
  ];
}
export function eligibleMemoryParams(ctx: ConversationContext) {
  const time = ctx.autonomy.storyTime || "";
  const normal = [...memoryScopeParams(ctx), time, time];
  return ctx.isFlashback
    ? [
        ...normal,
        ctx.story.id,
        ctx.conversation.id,
        ctx.conversation.id,
        ...historicalMemoryParams(
          ctx.story.id,
          ctx.character.id,
          ctx.persona.id,
          time,
        ),
      ]
    : normal;
}
type Row = {
  id: number;
  title: string;
  content: string;
  keywords: string;
  model: string | null;
  hash: string | null;
  dimensions: number | null;
  vector: Uint8Array | null;
};
const input = (row: Row) => [row.title, row.content, row.keywords].join("\n");
const hash = (row: Row) =>
  createHash("sha256")
    .update(JSON.stringify([row.title, row.content, row.keywords]))
    .digest("hex");
function rows(ctx: ConversationContext) {
  const db = openDatabase();
  try {
    return db
      .prepare(
        `SELECT m.id,m.title,m.content,m.keywords,e.model_name AS model,e.content_hash AS hash,e.dimensions,e.vector_blob AS vector FROM memory_items m LEFT JOIN memory_embeddings e ON e.memory_id=m.id WHERE ${eligibleMemorySql(ctx)} ORDER BY m.id`,
      )
      .all(...eligibleMemoryParams(ctx)) as Row[];
  } finally {
    db.close();
  }
}
const fresh = (r: Row) =>
  r.model === EMBEDDING_MODEL &&
  r.hash === hash(r) &&
  !!r.vector &&
  r.dimensions !== null &&
  r.vector.byteLength === r.dimensions * 4;
export function embeddingStatus(ctx: ConversationContext) {
  const records = rows(ctx);
  return {
    model: EMBEDDING_MODEL,
    total: records.length,
    indexed: records.filter(fresh).length,
  };
}
export async function embed(
  texts: string[],
  timeout = 60000,
  signal?: AbortSignal,
) {
  const response = await managedChat(
    EMBEDDING_MODEL,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(timeout)])
        : AbortSignal.timeout(timeout),
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: texts,
        truncate: false,
        keep_alive: "0s",
      }),
    },
    fetch,
    "embed",
  );
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("Modèle d'embeddings indisponible.");
  }
  const data = (await response.json()) as { embeddings?: unknown };
  if (
    !Array.isArray(data.embeddings) ||
    data.embeddings.length !== texts.length
  )
    throw new Error("Vecteurs invalides.");
  let dimensions = 0;
  return data.embeddings.map((v) => {
    if (
      !Array.isArray(v) ||
      v.length < 1 ||
      v.length > 4096 ||
      !v.every((n) => typeof n === "number" && Number.isFinite(n)) ||
      !(Math.hypot(...v) > 0) ||
      (dimensions && v.length !== dimensions)
    )
      throw new Error("Vecteur invalide.");
    dimensions = v.length;
    return v as number[];
  });
}
const indexing = new Set<number>();
export async function indexMemories(
  ctx: ConversationContext,
  generate = embed,
  signal?: AbortSignal,
) {
  if (indexing.has(ctx.conversation.id))
    throw new MemoryWorkflowError(409, "Indexation déjà en cours.");
  indexing.add(ctx.conversation.id);
  try {
    const pending = rows(ctx)
      .filter((r) => !fresh(r))
      .slice(0, 24);
    if (!pending.length) return embeddingStatus(ctx);
    const vectors = await generate(pending.map(input), 60000, signal);
    signal?.throwIfAborted();
    const db = openDatabase();
    try {
      db.exec("BEGIN IMMEDIATE");
      for (const [i, row] of pending.entries()) {
        const current = db
          .prepare(
            `SELECT m.id,m.title,m.content,m.keywords FROM memory_items m WHERE m.id=? AND ${eligibleMemorySql(ctx)}`,
          )
          .get(row.id, ...eligibleMemoryParams(ctx)) as Row | undefined;
        if (!current || hash(current) !== hash(row)) continue;
        const vector = vectors[i];
        const blob = Buffer.alloc(vector.length * 4);
        vector.forEach((v, j) => blob.writeFloatLE(v, j * 4));
        db.prepare(
          `INSERT INTO memory_embeddings(memory_id,model_name,dimensions,vector_blob,content_hash) VALUES(?,?,?,?,?) ON CONFLICT(memory_id) DO UPDATE SET model_name=excluded.model_name,dimensions=excluded.dimensions,vector_blob=excluded.vector_blob,content_hash=excluded.content_hash,embedded_at=CURRENT_TIMESTAMP`,
        ).run(row.id, EMBEDDING_MODEL, vector.length, blob, hash(row));
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    } finally {
      db.close();
    }
    return embeddingStatus(ctx);
  } finally {
    indexing.delete(ctx.conversation.id);
  }
}
export function cosine(vector: number[], blob: Uint8Array) {
  if (blob.byteLength !== vector.length * 4) return -1;
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  let dot = 0,
    a = 0,
    b = 0;
  for (let i = 0; i < vector.length; i++) {
    const x = vector[i],
      y = view.getFloat32(i * 4, true);
    dot += x * y;
    a += x * x;
    b += y * y;
  }
  return a && b ? dot / Math.sqrt(a * b) : -1;
}
const queryCache = new Map<string, number[]>();
let retryAfter = 0;
export async function semanticIds(
  ctx: ConversationContext,
  message: string,
  generate = embed,
  report?: (
    status: "disabled" | "unindexed" | "cache" | "semantic" | "fallback",
  ) => void,
) {
  if (!message.trim() || process.env.SIMCHAT_EMBEDDINGS === "0") {
    report?.("disabled");
    return [];
  }
  const candidates = rows(ctx).filter(fresh);
  if (!candidates.length) {
    report?.("unindexed");
    return [];
  }
  const key = message.trim().slice(0, 4000);
  const cached = generate === embed ? queryCache.get(key) : undefined;
  if (!cached && generate === embed && Date.now() < retryAfter) {
    report?.("fallback");
    return [];
  }
  try {
    const [query] = cached ? [cached] : await generate([key], 5000);
    if (!cached && generate === embed) {
      if (queryCache.size >= 64)
        queryCache.delete(queryCache.keys().next().value!);
      queryCache.set(key, query);
    }
    report?.(cached ? "cache" : "semantic");
    return (cached ? candidates : rows(ctx).filter(fresh))
      .map((r) => ({ id: r.id, score: cosine(query, r.vector!) }))
      .filter((r) => r.score >= 0.48)
      .sort((a, b) => b.score - a.score || a.id - b.id)
      .slice(0, 8)
      .map((r) => r.id);
  } catch {
    if (generate === embed) retryAfter = Date.now() + 60_000;
    report?.("fallback");
    return [];
  }
}
