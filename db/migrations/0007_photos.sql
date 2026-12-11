-- v6 -> v7: photos of exam questions a child adds to Fix my mistakes. The child draws a box around each
-- question on a photo of a paper; only that cropped part is uploaded (a JPEG of about 100-300 KB, kept as
-- base64 text), never the whole page. The question itself is saved in progress ('myq') with the photo's id.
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
