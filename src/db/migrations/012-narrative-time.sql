-- Narrative time is independent from the actual message creation date.
ALTER TABLE messages ADD COLUMN narrative_time TEXT;

-- Updating metadata must not fire FTS before the INSERT trigger has indexed
-- the new row. Only text/rowid changes require a reindex.
DROP TRIGGER messages_au;
CREATE TRIGGER messages_au AFTER UPDATE OF content,id ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, content) VALUES ('delete', old.id, old.content);
  INSERT INTO messages_fts(rowid, content) VALUES (new.id, new.content);
END;

CREATE TABLE story_time_markers (
  id INTEGER PRIMARY KEY,
  story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  conversation_id INTEGER REFERENCES conversations(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK(kind IN ('anchor','timeskip')),
  from_time TEXT,
  to_time TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  source_message_id INTEGER REFERENCES messages(id) ON DELETE SET NULL
) STRICT;
CREATE INDEX story_time_markers_story ON story_time_markers(story_id,id);

-- Preserve the existing clock as a starting reference, never backdate old messages.
INSERT INTO story_time_markers(story_id,kind,to_time,note)
SELECT id,'anchor',json_extract(tone_json,'$.simchatAutonomy.storyTime'),'Horloge existante lors de la migration'
FROM stories WHERE json_valid(tone_json)
AND json_type(tone_json,'$.simchatAutonomy.storyTime')='text'
AND length(json_extract(tone_json,'$.simchatAutonomy.storyTime'))=16;

-- Centralized stamping also covers openings, secondary dialogue and time jumps.
-- Corrections preserve the time of the original message, including unknown dates.
CREATE TRIGGER messages_narrative_time_insert AFTER INSERT ON messages
WHEN new.narrative_time IS NULL
BEGIN
  UPDATE messages SET narrative_time=CASE
    WHEN new.supersedes_message_id IS NOT NULL THEN (SELECT narrative_time FROM messages WHERE id=new.supersedes_message_id)
    ELSE (SELECT CASE WHEN json_valid(s.tone_json) THEN
      CASE WHEN length(json_extract(s.tone_json,'$.simchatAutonomy.storyTime'))=16
      THEN json_extract(s.tone_json,'$.simchatAutonomy.storyTime') END END
      FROM conversations c JOIN stories s ON s.id=c.story_id WHERE c.id=new.conversation_id)
  END WHERE id=new.id;
END;
