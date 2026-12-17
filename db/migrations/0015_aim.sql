-- v15: saved practice questions are matched to the kind of mistake they were written for, and a missed question
-- comes back first as itself, then as a different question on the same idea.
--
-- question_bank.aim: the kind of mistake a question was written for, from the mistake tags on the question the child
-- lost marks on, taking the first of concept, wording, read, units, count, arith, incomplete that she has ('idea' when
-- none: left blank, not taught yet or not tagged). A saved question goes to another child only when her mistake on
-- that question is the same kind, or she has no particular mistake to aim at ('idea'), when any question on it helps.
-- practice_questions.try_no: 1 for a first try; a retry is one more than the try it follows (retry_of).
ALTER TABLE question_bank ADD COLUMN aim TEXT NOT NULL DEFAULT 'idea';
ALTER TABLE practice_questions ADD COLUMN try_no INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS idx_pq_retry ON practice_questions(retry_of);

-- Questions already saved: the tags on the question they were first written from. A concept clinic question is
-- written for a misunderstanding, so it counts as a concept gap.
UPDATE question_bank SET aim = CASE WHEN clinic_level IS NOT NULL THEN 'concept' ELSE coalesce((
  SELECT CASE
      WHEN EXISTS (SELECT 1 FROM json_each(r.why) WHERE value = 'concept') THEN 'concept'
      WHEN EXISTS (SELECT 1 FROM json_each(r.why) WHERE value = 'wording') THEN 'wording'
      WHEN EXISTS (SELECT 1 FROM json_each(r.why) WHERE value = 'read') THEN 'read'
      WHEN EXISTS (SELECT 1 FROM json_each(r.why) WHERE value = 'units') THEN 'units'
      WHEN EXISTS (SELECT 1 FROM json_each(r.why) WHERE value = 'count') THEN 'count'
      WHEN EXISTS (SELECT 1 FROM json_each(r.why) WHERE value = 'arith') THEN 'arith'
      WHEN EXISTS (SELECT 1 FROM json_each(r.why) WHERE value = 'incomplete') THEN 'incomplete'
      ELSE 'idea' END
    FROM practice_questions q JOIN question_results r ON r.id = q.source_ref
   WHERE q.bank_id = question_bank.id AND r.why IS NOT NULL AND json_valid(r.why) AND json_type(r.why) = 'array'
   ORDER BY q.created_at LIMIT 1), 'idea') END;

-- Retries made so far (none in production when this ran).
UPDATE practice_questions SET try_no = 2 WHERE retry_of IS NOT NULL;
UPDATE practice_questions SET try_no = 3 WHERE retry_of IN (SELECT id FROM practice_questions WHERE retry_of IS NOT NULL);

INSERT INTO schema_version (version) SELECT 15 WHERE NOT EXISTS (SELECT 1 FROM schema_version WHERE version = 15);
