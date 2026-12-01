-- Klass8 practice papers sit beside the GCE past papers: built from Klass8's
-- own questions in the GCE format. 'past' papers are free for everyone;
-- 'practice' papers come with the platform charges (full access).
ALTER TABLE past_papers ADD COLUMN kind TEXT NOT NULL DEFAULT 'past';
