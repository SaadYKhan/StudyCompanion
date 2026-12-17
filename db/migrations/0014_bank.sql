-- v14: the question bank. Every practice question and flash card similar question the tutor writes is kept here
-- and given again before a new one is written: to the same child (a missed practice question comes back a week
-- later) and to any child who sat the same paper (matched by Pearson's paper reference and the question number).
CREATE TABLE IF NOT EXISTS question_bank (
  id           TEXT PRIMARY KEY,               -- qb_<16 hex>
  source_key   TEXT NOT NULL,                  -- 'ref:<paper reference>#<question>' for a Pearson or competition paper (any child who sat it),
                                               -- 'own:<student id>|<practice source_ref>' otherwise (only the child it was written for)
  style        TEXT NOT NULL,                  -- pearson | sat | comp | school
  subject      TEXT,
  unit         TEXT,
  topic        TEXT,
  kind         TEXT,                           -- number | choice | text
  marks        INTEGER,
  question     TEXT NOT NULL,                  -- as practice_questions.question
  answer       TEXT NOT NULL,                  -- as practice_questions.answer
  family_id    TEXT REFERENCES families(id) ON DELETE SET NULL,   -- the family it was written for
  shared       INTEGER,                        -- 1: may go to other families (passed the closeness check); 0: never; NULL: not checked yet
  closeness    TEXT,                           -- JSON: what the closeness check found
  clinic_level INTEGER,                        -- set when written for a concept clinic (1 short and direct, 2 exam standard, 3 harder)
  retired      INTEGER NOT NULL DEFAULT 0,     -- 1: never given again
  cost_micros  INTEGER NOT NULL DEFAULT 0,     -- what writing it cost
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_qb_source ON question_bank(source_key, style, created_at);
ALTER TABLE practice_questions ADD COLUMN bank_id TEXT;    -- the bank question this is a copy of
ALTER TABLE practice_questions ADD COLUMN retry_of TEXT;   -- set on a second or third try: the earlier copy (practice_questions.id)
CREATE INDEX IF NOT EXISTS idx_pq_bank ON practice_questions(bank_id, student_id);

CREATE TABLE IF NOT EXISTS card_bank (
  id           TEXT PRIMARY KEY,               -- cb_<16 hex>
  card_id      TEXT NOT NULL,                  -- the card's id in site/data/cards.js
  question     TEXT NOT NULL,
  answer       TEXT NOT NULL,
  family_id    TEXT REFERENCES families(id) ON DELETE SET NULL,
  retired      INTEGER NOT NULL DEFAULT 0,
  cost_micros  INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cb_card ON card_bank(card_id, created_at);
ALTER TABLE card_variants ADD COLUMN bank_id TEXT;
CREATE INDEX IF NOT EXISTS idx_cv_bank ON card_variants(bank_id, student_id);

-- Everything written so far goes into the bank. Questions from a Pearson paper (P-number reference) or a competition
-- paper are keyed by that paper; the rest stay with the child they were written for. The closeness check runs before
-- one of these first goes to another family (shared NULL).
INSERT OR IGNORE INTO question_bank (id, source_key, style, subject, unit, topic, kind, marks, question, answer, family_id, shared, clinic_level, cost_micros, created_at)
SELECT 'qb_' || substr(q.id, 4),
       CASE WHEN p.paper_ref GLOB 'P[0-9][0-9][0-9][0-9][0-9]*' OR (p.unit LIKE 'AMC%' AND coalesce(p.paper_ref, '') != '')
            THEN 'ref:' || p.paper_ref || '#' || r.question ELSE 'own:' || q.student_id || '|' || q.source_ref END,
       coalesce(json_extract(q.answer, '$.style'), 'pearson'), q.subject, p.unit, q.topic,
       json_extract(q.question, '$.kind'), json_extract(q.question, '$.marks'), q.question, q.answer, st.family_id, NULL, q.clinic_level, q.cost_micros, q.created_at
  FROM practice_questions q JOIN students st ON st.id = q.student_id
  LEFT JOIN question_results r ON r.id = q.source_ref LEFT JOIN papers p ON p.id = r.paper_id;
UPDATE practice_questions SET bank_id = 'qb_' || substr(id, 4) WHERE bank_id IS NULL;
INSERT OR IGNORE INTO card_bank (id, card_id, question, answer, family_id, created_at)
SELECT 'cb_' || substr(v.id, 4), v.card_id, v.question, v.answer, st.family_id, v.created_at FROM card_variants v JOIN students st ON st.id = v.student_id;
UPDATE card_variants SET bank_id = 'cb_' || substr(id, 4) WHERE bank_id IS NULL;

INSERT INTO schema_version (version) SELECT 14 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 14);
