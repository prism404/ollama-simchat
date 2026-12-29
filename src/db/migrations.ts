import type { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

export function migrateDatabase(db: DatabaseSync) {
  const version = db
    .prepare("SELECT value FROM app_meta WHERE key = 'schema_version'")
    .get()?.value;
  if (
    version !== "1" &&
    version !== "2" &&
    version !== "3" &&
    version !== "4" &&
    version !== "5" &&
    version !== "6" &&
    version !== "7" &&
    version !== "8" &&
    version !== "9" &&
    version !== "10"
  ) {
    throw new Error(
      `Version de schéma non prise en charge : ${String(version)}`,
    );
  }
  if (version === "1") {
    db.exec(
      readFileSync(
        new URL("./migrations/002-memory-review.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value = '2', updated_at = CURRENT_TIMESTAMP WHERE key = 'schema_version'",
    ).run();
  }

  if (version === "1" || version === "2") {
    db.exec(
      readFileSync(
        new URL("./migrations/003-character-images.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value = '3', updated_at = CURRENT_TIMESTAMP WHERE key = 'schema_version'",
    ).run();
  }
  if (version === "1" || version === "2" || version === "3") {
    db.exec(
      readFileSync(
        new URL("./migrations/004-avatar-crop.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value = '4', updated_at = CURRENT_TIMESTAMP WHERE key = 'schema_version'",
    ).run();
  }
  if (["1", "2", "3", "4"].includes(version)) {
    db.exec(
      readFileSync(
        new URL("./migrations/005-persona-images.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value='5', updated_at=CURRENT_TIMESTAMP WHERE key='schema_version'",
    ).run();
  }
  if (["1", "2", "3", "4", "5"].includes(version)) {
    db.exec(
      readFileSync(
        new URL("./migrations/006-story-setup.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value='6',updated_at=CURRENT_TIMESTAMP WHERE key='schema_version'",
    ).run();
  }
  if (!["7", "8", "9", "10"].includes(version)) {
    db.exec(
      readFileSync(
        new URL("./migrations/007-summary-sources.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value='7',updated_at=CURRENT_TIMESTAMP WHERE key='schema_version'",
    ).run();
  }
  if (!["8", "9", "10"].includes(version)) {
    db.exec(
      readFileSync(
        new URL("./migrations/008-memory-analysis.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value='8',updated_at=CURRENT_TIMESTAMP WHERE key='schema_version'",
    ).run();
  }
  if (!["9", "10"].includes(version)) {
    db.exec(
      readFileSync(
        new URL("./migrations/009-secondary-cast.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value='9',updated_at=CURRENT_TIMESTAMP WHERE key='schema_version'",
    ).run();
  }
  if (version !== "10") {
    db.exec(
      readFileSync(
        new URL("./migrations/010-secondary-learning.sql", import.meta.url),
        "utf8",
      ),
    );
    db.prepare(
      "UPDATE app_meta SET value='10',updated_at=CURRENT_TIMESTAMP WHERE key='schema_version'",
    ).run();
  }
}
