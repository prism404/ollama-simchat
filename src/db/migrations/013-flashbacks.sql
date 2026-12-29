CREATE TABLE story_flashbacks (
  story_id INTEGER PRIMARY KEY REFERENCES stories(id) ON DELETE CASCADE,
  parent_story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  parent_conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  conversation_id INTEGER NOT NULL UNIQUE REFERENCES conversations(id) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,
  character_name TEXT NOT NULL,
  persona_name TEXT NOT NULL,
  character_profile TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT '',
  persona_profile TEXT NOT NULL DEFAULT '',
  CHECK(story_id<>parent_story_id)
) STRICT;
CREATE INDEX story_flashbacks_parent ON story_flashbacks(parent_story_id,starts_at);

CREATE TABLE flashback_memory_transfers (
  source_memory_id INTEGER NOT NULL REFERENCES memory_items(id) ON DELETE CASCADE,
  target_memory_id INTEGER PRIMARY KEY REFERENCES memory_items(id) ON DELETE CASCADE,
  parent_conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  UNIQUE(source_memory_id,parent_conversation_id)
) STRICT;
CREATE TRIGGER flashback_transfer_deleted AFTER DELETE ON flashback_memory_transfers
BEGIN
  UPDATE memory_items SET lifecycle_status='invalidated' WHERE id=old.target_memory_id;
END;
