-- v8 -> v9: flash cards checked by the tutor. The child types an answer and the tutor marks it right, partly right
-- or not yet against the card. A card that is missed comes back later as a similar question (same fact, new wording
-- or a small example); those are kept here so the answer to a similar question is never taken from the page.
CREATE TABLE IF NOT EXISTS card_variants (
  id          TEXT PRIMARY KEY,               -- cv_<16 hex>
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  card_id     TEXT NOT NULL,                  -- the card's id in site/data/cards.js
  question    TEXT NOT NULL,
  answer      TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cv_student ON card_variants(student_id, card_id);
CREATE TABLE IF NOT EXISTS card_checks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  by_user     TEXT REFERENCES users(id) ON DELETE SET NULL,
  by_role     TEXT NOT NULL,                  -- 'student' or 'parent'
  card_id     TEXT NOT NULL,
  variant_id  TEXT,                           -- set when the similar question was asked
  response    TEXT NOT NULL,
  verdict     TEXT NOT NULL,                  -- 'right', 'partly', 'wrong' or 'flag' (a safety concern: not marked)
  feedback    TEXT,
  cost_micros INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cc_student ON card_checks(student_id, created_at);
INSERT INTO schema_version (version) SELECT 9 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 9);
