-- v10 -> v11: practice questions the tutor could not make. Every try costs money even when no question passes the
-- checks, so each failed request is kept: which question it was for, why each try failed, and what it cost. The Family
-- page counts them, and the reasons show why a question is hard to write a practice version of.
CREATE TABLE IF NOT EXISTS practice_failures (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  source_ref  TEXT NOT NULL,                  -- the question the practice was for (as practice_questions.source_ref)
  style       TEXT,                           -- pearson, sat, comp or school
  reasons     TEXT NOT NULL,                  -- JSON array: why each try failed (shape:…, disagree/…, review, error:…)
  cost_micros INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pf_student ON practice_failures(student_id, created_at);
INSERT INTO schema_version (version) SELECT 11 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 11);
