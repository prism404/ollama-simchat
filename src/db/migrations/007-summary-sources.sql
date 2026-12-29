-- STRICT tables make all composite primary-key columns NOT NULL. A first
-- summary has message sources but no predecessor, so use a surrogate key.
CREATE TABLE summary_sources_new (
  id INTEGER PRIMARY KEY,
  summary_id INTEGER NOT NULL REFERENCES summary_versions(id) ON DELETE CASCADE,
  source_summary_id INTEGER REFERENCES summary_versions(id) ON DELETE CASCADE,
  source_conversation_id INTEGER REFERENCES conversations(id) ON DELETE CASCADE,
  source_message_start_id INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  source_message_end_id INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  CHECK (source_summary_id IS NOT NULL OR source_conversation_id IS NOT NULL)
) STRICT;
INSERT INTO summary_sources_new(summary_id, source_summary_id, source_conversation_id, source_message_start_id, source_message_end_id)
SELECT summary_id, source_summary_id, source_conversation_id, source_message_start_id, source_message_end_id FROM summary_sources;
DROP TABLE summary_sources;
ALTER TABLE summary_sources_new RENAME TO summary_sources;
CREATE UNIQUE INDEX idx_summary_source_unique ON summary_sources(summary_id, COALESCE(source_summary_id,-1), COALESCE(source_conversation_id,-1), COALESCE(source_message_start_id,-1));
