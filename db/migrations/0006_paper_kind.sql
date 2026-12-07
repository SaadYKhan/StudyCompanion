-- v5 -> v6: what kind of paper a marked paper is, so a school classroom test can be told apart from a
-- Pearson past paper on the site. 'paper' (a past paper or worksheet, the default) or 'school' (a school test).
ALTER TABLE papers ADD COLUMN kind TEXT NOT NULL DEFAULT 'paper';
INSERT INTO schema_version (version) SELECT 6 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 6);
