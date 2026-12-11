-- v7 -> v8: practice questions. For a question a child lost marks on, the tutor writes a new question on the
-- same idea (new numbers, new situation); a second call solves it independently before it is shown. The
-- answer, marking points and worked solution stay on the server until the child has answered. One attempt
-- per question; tracking (how many similar questions tried, how many fully right) is read from the attempts.
CREATE TABLE IF NOT EXISTS practice_questions (
  id          TEXT PRIMARY KEY,               -- pq_<16 hex>
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  source_ref  TEXT NOT NULL,                  -- question_results.id, or 'mine:<key>' for a question the child added
  subject     TEXT,
  topic       TEXT,                           -- topic key, e.g. 'kin'
  created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  question    TEXT NOT NULL,                  -- JSON shown to the child: kind, stem, marks, figure, options, answer line
  answer      TEXT NOT NULL,                  -- JSON kept back until answered: value and range or letter, units, points, solution
  cost_micros INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pq_student ON practice_questions(student_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pq_source ON practice_questions(student_id, source_ref);
CREATE TABLE IF NOT EXISTS practice_attempts (
  question_id TEXT PRIMARY KEY REFERENCES practice_questions(id) ON DELETE CASCADE,   -- one attempt per question
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  by_user     TEXT REFERENCES users(id) ON DELETE SET NULL,
  by_role     TEXT NOT NULL,                  -- 'student' or 'parent' (a parent trying it out is not the child's result)
  response    TEXT NOT NULL,                  -- JSON: value, unit, letter, text, working
  marks       INTEGER NOT NULL,
  max_marks   INTEGER NOT NULL,
  feedback    TEXT,                           -- JSON: points earned, comment
  cost_micros INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pa_student ON practice_attempts(student_id, created_at);
INSERT INTO schema_version (version) SELECT 8 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 8);
