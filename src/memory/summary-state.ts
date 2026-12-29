import type { DatabaseSync } from "node:sqlite";

export { SUMMARY_MAX_CHARS } from "./summary-limits.ts";
export const SUMMARY_BATCH_LIMIT = 32;

export type SummaryScope = {
  conversationId: number;
  storyId: number;
  characterId: number;
  relationshipId: number | null;
};

export type SummaryRow = {
  id: number;
  version: number;
  previousId: number | null;
  content: string;
  status: "proposed" | "approved" | "corrected" | "rejected" | "superseded";
  createdAt: string;
  reviewedAt: string | null;
  metadata: string;
};

export type SummaryMetadata = {
  workflow: "rolling-v1";
  conversationId: number;
  baseId: number | null;
  fromSequence: number;
  throughSequence: number;
  sourceWatermark: number;
  messageCount: number;
  sourceMessageIds: number[];
  digest: string;
};

export function summaryMetadata(
  row: Pick<SummaryRow, "metadata">,
): SummaryMetadata {
  return JSON.parse(row.metadata) as SummaryMetadata;
}

export function listRollingRows(
  db: DatabaseSync,
  scope: SummaryScope,
  approvedOnly = false,
) {
  return db
    .prepare(
      `
    SELECT s.id,s.version_number AS version,s.previous_version_id AS previousId,
    s.content,s.review_status AS status,s.created_at AS createdAt,s.reviewed_at AS reviewedAt,
    s.structured_state_json AS metadata
    FROM summary_versions s
    WHERE s.story_id=? AND s.character_id=? AND s.relationship_id IS ?
    AND s.summary_type='rolling'
    AND json_valid(s.structured_state_json)
    AND json_extract(s.structured_state_json,'$.workflow')='rolling-v1'
    AND json_extract(s.structured_state_json,'$.conversationId')=?
    AND EXISTS (SELECT 1 FROM summary_sources src WHERE src.summary_id=s.id AND src.source_conversation_id=?)
    ${approvedOnly ? "AND s.review_status IN ('approved','corrected')" : ""}
    ORDER BY s.version_number DESC ${approvedOnly ? "LIMIT 1" : ""}
  `,
    )
    .all(
      scope.storyId,
      scope.characterId,
      scope.relationshipId,
      scope.conversationId,
      scope.conversationId,
    ) as SummaryRow[];
}

export function isSummaryStale(
  db: DatabaseSync,
  scope: SummaryScope,
  row: Pick<SummaryRow, "metadata">,
) {
  const { throughSequence, sourceWatermark } = summaryMetadata(row);
  // Messages are append-only. A later correction to a covered message
  // invalidates the rolling chain, even if it is itself corrected later.
  return !!db
    .prepare(
      `
    SELECT 1 FROM messages original JOIN messages correction
      ON correction.supersedes_message_id=original.id
    WHERE original.conversation_id=? AND original.sequence_number<=?
    AND (correction.conversation_id<>? OR correction.sequence_number>?)
    LIMIT 1
  `,
    )
    .get(
      scope.conversationId,
      throughSequence,
      scope.conversationId,
      sourceWatermark,
    );
}

export function latestApprovedSummary(
  db: DatabaseSync,
  scope: SummaryScope,
  rows = listRollingRows(db, scope, true),
) {
  const latest = rows.find(
    (row) => row.status === "approved" || row.status === "corrected",
  );
  return latest && !isSummaryStale(db, scope, latest) ? latest : null;
}
