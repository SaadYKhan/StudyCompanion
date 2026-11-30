-- v4 -> v5: puzzle help on the Puzzles page. A cheaper tutor with its own switch (on by default, so a parent
-- can leave the question tutor off), and the puzzle each puzzle chat is about.
ALTER TABLE chat_settings ADD COLUMN puzzle_help INTEGER NOT NULL DEFAULT 1;
ALTER TABLE chat_threads ADD COLUMN context_json TEXT;
INSERT INTO schema_version (version) SELECT 5 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 5);
