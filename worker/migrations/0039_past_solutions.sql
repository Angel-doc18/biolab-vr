-- The GCE solutions engine's progress on a paper kept as printed pages
-- (server/gce-solve.mjs): JSON { stage: 'reading' | 'solving' | 'done',
-- questions, solved, verified, held, pages, gaps, at }. NULL: not started.
ALTER TABLE past_papers ADD COLUMN solutions TEXT;
