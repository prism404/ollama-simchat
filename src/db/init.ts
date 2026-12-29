import { existsSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { backup } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  CURRENT_SCHEMA_VERSION,
  migrateDatabase,
  supportedSchemaVersion,
} from "./migrations.ts";
import { databasePath, openDatabase } from "./connection.ts";

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const schema = readFileSync(join(currentDirectory, "schema.sql"), "utf8");
const alreadyExists = existsSync(databasePath);
const db = openDatabase();

try {
  if (
    alreadyExists &&
    db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='app_meta'",
      )
      .get()
  ) {
    const version = db
      .prepare("SELECT value FROM app_meta WHERE key='schema_version'")
      .get()?.value;
    const supported = supportedSchemaVersion(version);
    if (supported !== null && supported < CURRENT_SCHEMA_VERSION) {
      const backupPath =
        databasePath + ".backup-v" + version + "-" + randomUUID() + ".db";
      await backup(db, backupPath);
      console.log(`Sauvegarde avant migration : ${backupPath}`);
    }
  }
} catch (error) {
  db.close();
  throw error;
}
try {
  db.exec("BEGIN IMMEDIATE");
  db.exec(schema);
  migrateDatabase(db);
  db.exec("COMMIT");
  console.log(`Database initialized: ${databasePath}`);
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
} finally {
  db.close();
}
