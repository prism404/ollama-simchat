CREATE TABLE IF NOT EXISTS memory_conflict_checks (
  id INTEGER PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  actor_key INTEGER NOT NULL DEFAULT 0,
  left_id INTEGER NOT NULL,
  right_id INTEGER NOT NULL,
  left_hash TEXT NOT NULL,
  right_hash TEXT NOT NULL,
  left_snapshot TEXT NOT NULL CHECK(json_valid(left_snapshot)),
  right_snapshot TEXT NOT NULL CHECK(json_valid(right_snapshot)),
  classification TEXT NOT NULL CHECK(classification IN ('contradiction','evolution','uncertain','compatible')),
  category TEXT NOT NULL,
  severity INTEGER NOT NULL CHECK(severity BETWEEN 1 AND 5),
  explanation TEXT NOT NULL,
  suggestion TEXT NOT NULL,
  decision TEXT CHECK(decision IN ('dismiss','confirm','keep_left','keep_right')),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(left_id < right_id),
  UNIQUE(conversation_id,actor_key,left_id,right_id,left_hash,right_hash)
) STRICT;
CREATE INDEX IF NOT EXISTS memory_conflict_scope ON memory_conflict_checks(conversation_id,actor_key);
