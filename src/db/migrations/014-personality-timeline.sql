-- Existing flashbacks retain their original explicit personality.
ALTER TABLE story_flashbacks ADD COLUMN personality_timeline_json TEXT;
