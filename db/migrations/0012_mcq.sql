-- v11 -> v12: multiple choice practice. Each answer a child gives on the Multiple choice page (questions from the
-- papers they sat, in worker/mcqbank.js). Only the child's own answers are kept: a parent trying one is marked but
-- not saved. Progress (right now, secure, due again) is worked out from these on the page.
CREATE TABLE IF NOT EXISTS mcq_attempts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  item_id     TEXT NOT NULL,                  -- paper slug : question, e.g. wph11-2506:Q3
  choice      TEXT NOT NULL,                  -- A to E
  ok          INTEGER NOT NULL,               -- 1 right, 0 not
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_mcq_student ON mcq_attempts(student_id, id);
INSERT INTO schema_version (version) SELECT 12 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 12);
