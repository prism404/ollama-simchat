CREATE TABLE IF NOT EXISTS phone_initiative_attempts (
  marker_id INTEGER PRIMARY KEY REFERENCES story_time_markers(id) ON DELETE CASCADE,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id),
  narrative_time TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('attempted','sent','skipped','failed'))
) STRICT;
CREATE INDEX IF NOT EXISTS phone_initiative_conversation ON phone_initiative_attempts(conversation_id,narrative_time);
