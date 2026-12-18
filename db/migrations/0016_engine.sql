-- v16: the study engine (Insights). What each child is entered for, kept in the database rather than in the site's
-- code, so any family's child can be set up without changing the site; and the parent's switch that shows the
-- Insights page to the child (parents always see it). The rows for a child are added by a parent or by Claude, with
-- an audit_log row; this migration adds none.
CREATE TABLE IF NOT EXISTS enrolments (
  id          TEXT PRIMARY KEY,
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  board       TEXT NOT NULL,                      -- the engine's board, e.g. 'pearson-ial' (site/engine/boards/)
  unit        TEXT NOT NULL,                      -- the board's unit code, e.g. 'WPH11'
  series      TEXT,                               -- the exam series, 'YYYY-MM' (e.g. '2027-06' for May/June 2027)
  exam_date   TEXT,                               -- YYYY-MM-DD, when known
  optional    INTEGER NOT NULL DEFAULT 0,         -- 1: one of a choice not made yet (e.g. S1 or M1)
  status      TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'sat', 'dropped')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (student_id, board, unit, series)
);
CREATE INDEX IF NOT EXISTS idx_enrol_student ON enrolments(student_id);
CREATE TABLE IF NOT EXISTS engine_settings (
  student_id  TEXT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  show_child  INTEGER NOT NULL DEFAULT 0,         -- 1: the child sees the Insights page too
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by  TEXT REFERENCES users(id) ON DELETE SET NULL
);
INSERT INTO schema_version (version) SELECT 16 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 16);
