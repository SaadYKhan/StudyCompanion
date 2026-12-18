-- Study Companion database, schema v3 (v2 added position columns, v3 the tutor chat).
-- Built for many families from day one: every row hangs off a family,
-- and a person sees a child's data only through a membership.
-- Apply with: wrangler d1 execute studycompanion-db --remote --file=db/schema.sql

CREATE TABLE IF NOT EXISTS schema_version (
  version    INTEGER NOT NULL,
  applied_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS families (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Anyone who signs in: parents, students, tutors. The email is the sign-in identity.
CREATE TABLE IF NOT EXISTS users (
  id           TEXT PRIMARY KEY,
  email        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT
);

-- Children. Initials only on the site; no full names stored.
CREATE TABLE IF NOT EXISTS students (
  id           TEXT PRIMARY KEY,
  family_id    TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  legacy_code  TEXT,            -- 'a' / 'b' in the old static data files
  year_group   TEXT,
  curriculum   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_students_family ON students(family_id);

-- Who can see what. Parent rows have no student_id (they see every child in the family);
-- student and tutor rows name the one child they belong to.
CREATE TABLE IF NOT EXISTS memberships (
  id         TEXT PRIMARY KEY,
  family_id  TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('parent', 'student', 'tutor')),
  student_id TEXT REFERENCES students(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((role = 'parent' AND student_id IS NULL) OR (role <> 'parent' AND student_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_membership ON memberships(family_id, user_id, role, IFNULL(student_id, ''));
CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id);

-- One row per marked paper (or per tutor summary of a paper).
CREATE TABLE IF NOT EXISTS papers (
  id           TEXT PRIMARY KEY,   -- student_id || ':' || code
  student_id   TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  code         TEXT NOT NULL,      -- short id used on the site, e.g. ph24
  subject      TEXT,
  unit         TEXT,
  label        TEXT,
  paper_ref    TEXT,               -- Pearson paper reference, e.g. P78391RA
  sat_note     TEXT,
  score_text   TEXT,               -- as shown, e.g. "37 / 80" or "tutor's grade A"
  marks_scored REAL,
  marks_total  REAL,
  source       TEXT NOT NULL DEFAULT 'manual',  -- manual | legacy-import | claude
  position     INTEGER NOT NULL DEFAULT 0,      -- display order of papers
  kind         TEXT NOT NULL DEFAULT 'paper',   -- paper (past paper or worksheet) | school (a school classroom test)
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (student_id, code)
);

-- Question-by-question results: her answer, the right answer, the mistake and the fix.
CREATE TABLE IF NOT EXISTS question_results (
  id           TEXT PRIMARY KEY,   -- paper_id || '#' || question label, e.g. ...:ph24#Q3(a)
  paper_id     TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  seq          INTEGER NOT NULL,
  question     TEXT NOT NULL,
  section      TEXT,
  topic        TEXT,
  also_topics  TEXT,               -- JSON array
  marks_scored REAL,
  marks_max    REAL,
  why          TEXT,               -- JSON array of mistake tags
  prompt       TEXT,
  answer       TEXT,
  correct      TEXT,
  mistake      TEXT,
  fix          TEXT,
  extra        TEXT,               -- JSON for any other fields
  position     INTEGER NOT NULL DEFAULT 0,  -- display order across the question log
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_qr_paper ON question_results(paper_id, seq);

-- What the child does on the site: card boxes, topic ratings, redo ticks, checklists.
-- One JSON blob per kind, the same shapes the site keeps in the browser today.
CREATE TABLE IF NOT EXISTS progress (
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (student_id, kind)
);

-- Every change, who made it and how (a person, Claude on a parent's behalf, or the system).
CREATE TABLE IF NOT EXISTS audit_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  at            TEXT NOT NULL DEFAULT (datetime('now')),
  family_id     TEXT,
  actor_user_id TEXT,
  actor_kind    TEXT NOT NULL DEFAULT 'user' CHECK (actor_kind IN ('user', 'claude', 'system')),
  action        TEXT NOT NULL,
  entity        TEXT,
  entity_id     TEXT,
  detail        TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_family ON audit_log(family_id, at);

-- Per-child settings a parent controls. Off until a parent turns it on.
CREATE TABLE IF NOT EXISTS chat_settings (
  student_id        TEXT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  enabled           INTEGER NOT NULL DEFAULT 0,
  puzzle_help       INTEGER NOT NULL DEFAULT 1,       -- puzzle help on the Puzzles page (smaller model); v5
  daily_limit       INTEGER NOT NULL DEFAULT 100,     -- messages a day
  quiet_from        TEXT NOT NULL DEFAULT '22:00',    -- no longer used: the tutor has no time-of-day limit
  quiet_to          TEXT NOT NULL DEFAULT '06:00',
  monthly_cap_cents INTEGER NOT NULL DEFAULT 500,     -- spend cap per calendar month
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by        TEXT REFERENCES users(id) ON DELETE SET NULL
);
-- One conversation, usually about one marked question.
CREATE TABLE IF NOT EXISTS chat_threads (
  id           TEXT PRIMARY KEY,
  student_id   TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  started_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  context_kind TEXT NOT NULL DEFAULT 'question',
  context_ref  TEXT,                                  -- question_results.id
  title        TEXT,
  flagged      INTEGER NOT NULL DEFAULT 0,            -- a safety message was shown
  context_json TEXT,                                  -- for a puzzle: the puzzle and its answer, as the page sent it; v5
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_threads_student ON chat_threads(student_id, updated_at);
CREATE TABLE IF NOT EXISTS chat_messages (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id      TEXT NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  role           TEXT NOT NULL CHECK (role IN ('student', 'tutor', 'notice')),
  author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  content        TEXT NOT NULL,
  flag           TEXT,          -- off_topic | safety | reply_blocked
  withheld       TEXT,          -- a tutor reply that failed the check (parents can see it)
  input_tokens   INTEGER,
  output_tokens  INTEGER,
  cost_micros    INTEGER,       -- millionths of a dollar
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_msgs_thread ON chat_messages(thread_id, id);
CREATE TABLE IF NOT EXISTS chat_usage (
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  day         TEXT NOT NULL,    -- Dubai date
  messages    INTEGER NOT NULL DEFAULT 0,
  cost_micros INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (student_id, day)
);

INSERT INTO schema_version (version) SELECT 3 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 3);

CREATE TABLE IF NOT EXISTS push_subs (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,          -- the browser's push service address for this device
  p256dh     TEXT NOT NULL,                 -- the device's public key (messages are encrypted to it)
  auth       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_ok_at TEXT,
  fails      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_subs(user_id);
-- Keys the Worker makes for itself (the VAPID key pair for push), so none are handled by hand.
CREATE TABLE IF NOT EXISTS app_keys (
  name       TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO schema_version (version) SELECT 4 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 4);

INSERT INTO schema_version (version) SELECT 5 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 5);
INSERT INTO schema_version (version) SELECT 6 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 6);

-- Photos of questions a child adds (only the cropped question, never the whole page).
CREATE TABLE IF NOT EXISTS photos (
  id         TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  added_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  mime       TEXT NOT NULL,
  bytes      INTEGER NOT NULL,
  width      INTEGER,
  height     INTEGER,
  data       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_photos_student ON photos(student_id);
INSERT INTO schema_version (version) SELECT 7 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 7);

-- Practice questions written for a child from a question they lost marks on, and their attempts.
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
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  clinic_id    TEXT,                          -- v13: a question set by the concept clinic (clinics.id), else NULL
  clinic_item  INTEGER,                       -- which of the lesson's misunderstandings it targets (0, 1, 2)
  clinic_phase TEXT,                          -- 'p' practise, 'c' the check a week later
  clinic_level INTEGER,                       -- 1 short and direct, 2 exam standard, 3 harder
  bank_id     TEXT,                           -- v14: the question_bank question this is a copy of
  retry_of    TEXT,                           -- v14: on a second or third try, the earlier copy (practice_questions.id)
  try_no      INTEGER NOT NULL DEFAULT 1      -- v15: 1 for a first try; 2 the same question again; 3 a different one on the same idea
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

-- v9: flash cards checked by the tutor (see migrations/0009_cards.sql)
CREATE TABLE IF NOT EXISTS card_variants (
  id          TEXT PRIMARY KEY,               -- cv_<16 hex>
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  card_id     TEXT NOT NULL,                  -- the card's id in site/data/cards.js
  question    TEXT NOT NULL,
  answer      TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  bank_id     TEXT                            -- v14: the card_bank question this is a copy of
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

-- v10: Report a mistake (see migrations/0010_reports.sql)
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

-- v11: practice questions the tutor could not make (see migrations/0011_practice_failures.sql)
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

-- v12: multiple choice practice (see migrations/0012_mcq.sql)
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

-- v13: the concept clinic (see migrations/0013_clinic.sql and worker/clinic.js)
CREATE TABLE IF NOT EXISTS clinics (
  id          TEXT PRIMARY KEY,               -- cl_<16 hex>
  student_id  TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject     TEXT NOT NULL,
  unit        TEXT,
  topic       TEXT NOT NULL,                  -- topic key, e.g. 'force'
  topic_name  TEXT,
  lesson      TEXT NOT NULL,                  -- JSON: { summary, items: [{ title, pattern, idea, example: { question, solution }, rule, refs }] }
  sources     TEXT NOT NULL,                  -- JSON: the question_results ids it was made from
  cost_micros INTEGER NOT NULL DEFAULT 0,
  created_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_clinics_student ON clinics(student_id, created_at);
CREATE INDEX IF NOT EXISTS idx_pq_clinic ON practice_questions(clinic_id);
INSERT INTO schema_version (version) SELECT 13 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 13);

-- v14: the question bank (see migrations/0014_bank.sql)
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
  aim          TEXT NOT NULL DEFAULT 'idea',   -- v15: the kind of mistake it was written for (concept, wording, read, units, count, arith,
                                               -- incomplete), or 'idea' when there was none in particular (left blank, not taught yet)
  retired      INTEGER NOT NULL DEFAULT 0,     -- 1: never given again
  cost_micros  INTEGER NOT NULL DEFAULT 0,     -- what writing it cost
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_qb_source ON question_bank(source_key, style, created_at);
CREATE INDEX IF NOT EXISTS idx_pq_bank ON practice_questions(bank_id, student_id);
CREATE INDEX IF NOT EXISTS idx_pq_retry ON practice_questions(retry_of);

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
CREATE INDEX IF NOT EXISTS idx_cv_bank ON card_variants(bank_id, student_id);
INSERT INTO schema_version (version) SELECT 14 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 14);
INSERT INTO schema_version (version) SELECT 15 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 15);
-- v16: the study engine (Insights): what each child is entered for, and whether the child sees Insights.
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
