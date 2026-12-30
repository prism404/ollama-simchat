CREATE TABLE IF NOT EXISTS phone_exchanges (
  id INTEGER PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id),
  contact_key TEXT NOT NULL,
  trace_message_id INTEGER NOT NULL UNIQUE REFERENCES messages(id),
  outgoing TEXT NOT NULL,
  incoming TEXT NOT NULL,
  narrative_time TEXT,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
CREATE INDEX IF NOT EXISTS phone_exchanges_contact ON phone_exchanges(conversation_id,contact_key,id);
