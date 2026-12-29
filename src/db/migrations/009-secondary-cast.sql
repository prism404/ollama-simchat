CREATE TABLE IF NOT EXISTS conversation_secondary_cast (
  id INTEGER PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  public_role TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT '',
  private_knowledge TEXT NOT NULL DEFAULT '',
  main_knowledge TEXT NOT NULL DEFAULT '',
  present_since INTEGER CHECK(present_since IS NULL OR present_since >= 1),
  archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
  UNIQUE(conversation_id, name)
) STRICT;

CREATE TABLE IF NOT EXISTS secondary_presence_intervals (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER NOT NULL REFERENCES conversation_secondary_cast(id) ON DELETE CASCADE,
  start_sequence INTEGER NOT NULL CHECK(start_sequence>=1),
  end_sequence INTEGER CHECK(end_sequence IS NULL OR end_sequence>=start_sequence)
) STRICT;
CREATE INDEX IF NOT EXISTS secondary_presence_actor_idx ON secondary_presence_intervals(actor_id,start_sequence,end_sequence);
