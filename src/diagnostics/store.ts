import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { databasePath } from "../db/connection.ts";
import type { GenerationDiagnostic, RunningModel } from "./types.ts";

// Separate from the character database. No conversation IDs or text are stored.
export const diagnosticPath = databasePath + ".diagnostics.sqlite";
export const historyLimit = 200;

function open() {
  mkdirSync(dirname(diagnosticPath), { recursive: true });
  const db = new DatabaseSync(diagnosticPath);
  try {
    db.exec(
      "PRAGMA busy_timeout=1000; CREATE TABLE IF NOT EXISTS generations (id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL)",
    );
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function recordDiagnostic(metric: GenerationDiagnostic): number | null {
  try {
    const db = open();
    try {
      db.exec("BEGIN IMMEDIATE");
      try {
        const id = Number(
          db
            .prepare("INSERT INTO generations(payload) VALUES (?)")
            .run(JSON.stringify(metric)).lastInsertRowid,
        );
        db.prepare(
          "DELETE FROM generations WHERE id NOT IN (SELECT id FROM generations ORDER BY id DESC LIMIT ?)",
        ).run(historyLimit);
        db.exec("COMMIT");
        return id;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    } finally {
      db.close();
    }
  } catch {
    // Diagnostics are best effort and must never fail a conversation.
    return null;
  }
}

export function attachRunningModel(id: number, model: RunningModel) {
  try {
    if (!existsSync(diagnosticPath)) return;
    const db = new DatabaseSync(diagnosticPath);
    try {
      db.exec("PRAGMA busy_timeout=1000");
      db.prepare(
        "UPDATE generations SET payload=json_set(payload,'$.runningModel',json(?)) WHERE id=?",
      ).run(JSON.stringify(model), id);
    } finally {
      db.close();
    }
  } catch {
    /* Optional snapshot. */
  }
}

export function readDiagnostics(): {
  historyAvailable: boolean;
  history: GenerationDiagnostic[];
} {
  try {
    const db = open();
    try {
      const history = db
        .prepare("SELECT payload FROM generations ORDER BY id DESC LIMIT ?")
        .all(historyLimit)
        .map((row) => JSON.parse(String(row.payload)) as GenerationDiagnostic);
      return { historyAvailable: true, history };
    } finally {
      db.close();
    }
  } catch {
    return { historyAvailable: false, history: [] };
  }
}
