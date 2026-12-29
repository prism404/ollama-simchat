CREATE TABLE IF NOT EXISTS memory_analyzed_messages (
  message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  analyzed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE INDEX IF NOT EXISTS idx_messages_supersedes ON messages(supersedes_message_id);
CREATE INDEX IF NOT EXISTS idx_memory_sources_message ON memory_sources(message_id);
