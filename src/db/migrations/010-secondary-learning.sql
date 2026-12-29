CREATE TABLE IF NOT EXISTS secondary_memories (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER NOT NULL REFERENCES conversation_secondary_cast(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('fact','belief','event','promise','preference')),
  content TEXT NOT NULL,
  importance INTEGER NOT NULL CHECK(importance BETWEEN 1 AND 5),
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','corrected','rejected','archived')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(actor_id,fingerprint)
) STRICT;
CREATE TABLE IF NOT EXISTS secondary_memory_sources (
  memory_id INTEGER NOT NULL REFERENCES secondary_memories(id) ON DELETE CASCADE,
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE RESTRICT,
  excerpt TEXT NOT NULL,
  author TEXT NOT NULL,
  digest TEXT NOT NULL,
  PRIMARY KEY(memory_id,message_id)
) STRICT;
CREATE TABLE IF NOT EXISTS secondary_memory_reviews (
  id INTEGER PRIMARY KEY,
  memory_id INTEGER NOT NULL REFERENCES secondary_memories(id) ON DELETE CASCADE,
  decision TEXT NOT NULL,
  previous_content TEXT NOT NULL,
  resulting_content TEXT NOT NULL,
  reviewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE TABLE IF NOT EXISTS secondary_analyzed_messages (
  actor_id INTEGER NOT NULL REFERENCES conversation_secondary_cast(id) ON DELETE CASCADE,
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  PRIMARY KEY(actor_id,message_id)
) STRICT;
CREATE INDEX IF NOT EXISTS secondary_memory_actor_status ON secondary_memories(actor_id,status);
