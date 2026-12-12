-- v9 -> v10: "Report a mistake". A child or parent can report anything on the site they think is wrong (a flash
-- card, a similar question, a practice question, a tutor's answer, the marking of a question); the flash card
-- checker also reports a card it thinks is wrong. Each report waits here, open, until a person fixes or dismisses it.
CREATE TABLE IF NOT EXISTS reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  by_user     TEXT REFERENCES users(id) ON DELETE SET NULL,
  by_role     TEXT,                           -- 'student' or 'parent'
  source      TEXT NOT NULL,                  -- 'child', 'parent' or 'checker'
  kind        TEXT NOT NULL,                  -- 'card', 'card_variant', 'practice', 'chat' or 'question'
  ref         TEXT NOT NULL,                  -- card id, cv_ id, pq_ id, chat message id or question_results id
  note        TEXT,
  status      TEXT NOT NULL DEFAULT 'open',   -- 'open', 'fixed' or 'dismissed'
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reports_student ON reports(student_id, status);
CREATE INDEX IF NOT EXISTS idx_reports_ref ON reports(kind, ref);
INSERT INTO schema_version (version) SELECT 10 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 10);
