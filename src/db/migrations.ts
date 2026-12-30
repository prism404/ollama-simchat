import type { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

// Position 0 describes the migration from schema 1 to schema 2.
const migrations = [
  "002-memory-review.sql",
  "003-character-images.sql",
  "004-avatar-crop.sql",
  "005-persona-images.sql",
  "006-story-setup.sql",
  "007-summary-sources.sql",
  "008-memory-analysis.sql",
  "009-secondary-cast.sql",
  "010-secondary-learning.sql",
  "011-memory-conflicts.sql",
  "012-narrative-time.sql",
  "013-flashbacks.sql",
  "014-personality-timeline.sql",
  "015-phone.sql",
  "016-phone-initiative.sql",
] as const;
export const CURRENT_SCHEMA_VERSION = migrations.length + 1;

export function supportedSchemaVersion(value: unknown): number | null {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const version = Number(value);
  return Number.isSafeInteger(version) && version <= CURRENT_SCHEMA_VERSION
    ? version
    : null;
}

export function migrateDatabase(db: DatabaseSync) {
  const raw = db
    .prepare("SELECT value FROM app_meta WHERE key = 'schema_version'")
    .get()?.value;
  const version = supportedSchemaVersion(raw);
  if (version === null)
    throw new Error(`Version de schéma non prise en charge : ${String(raw)}`);
  const update = db.prepare(
    "UPDATE app_meta SET value=?, updated_at=CURRENT_TIMESTAMP WHERE key='schema_version'",
  );
  for (let next = version + 1; next <= CURRENT_SCHEMA_VERSION; next++) {
    db.exec(
      readFileSync(
        new URL(`./migrations/${migrations[next - 2]}`, import.meta.url),
        "utf8",
      ),
    );
    update.run(String(next));
  }
}
