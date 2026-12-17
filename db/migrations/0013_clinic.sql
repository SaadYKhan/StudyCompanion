-- v13: the concept clinic. A lesson per topic (the misunderstandings behind the marks lost on it), then practice
-- questions tagged with it: practise at rising difficulty, and a check a week later (worker/clinic.js).
CREATE TABLE IF NOT EXISTS clinics (
  id          TEXT PRIMARY KEY,
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject     TEXT NOT NULL,
  unit        TEXT,
  topic       TEXT NOT NULL,
  topic_name  TEXT,
  lesson      TEXT NOT NULL,
  sources     TEXT NOT NULL,
  cost_micros INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_clinics_student ON clinics(student_id, created_at);
ALTER TABLE practice_questions ADD COLUMN clinic_id TEXT;
ALTER TABLE practice_questions ADD COLUMN clinic_item INTEGER;
ALTER TABLE practice_questions ADD COLUMN clinic_phase TEXT;
ALTER TABLE practice_questions ADD COLUMN clinic_level INTEGER;
CREATE INDEX IF NOT EXISTS idx_pq_clinic ON practice_questions(clinic_id);
INSERT INTO schema_version (version) SELECT 13 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 13);
