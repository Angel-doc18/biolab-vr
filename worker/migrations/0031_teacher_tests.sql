-- A teacher's own test paper (kind 'test'): typed, photographed or uploaded,
-- checked, then printed as a black and white PDF with its marking guide. It
-- uses the past paper steps (pages, reading the questions, solving) but is
-- never listed among the past papers.
ALTER TABLE past_papers ADD COLUMN header TEXT;          -- JSON { school, subjectName, className, term, sequence, minutes, instructions }
ALTER TABLE past_papers ADD COLUMN approved_at INTEGER;  -- when the teacher approved it for printing
