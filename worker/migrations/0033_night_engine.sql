-- The night engine: every question of the app (lesson examples, lesson
-- checks, topic quizzes) solved, checked by a second pass and kept, so the
-- board opens at once and works offline. A multiple choice answer that does
-- not match the bank is kept aside for a person to look at.
CREATE TABLE night_items (
  id TEXT PRIMARY KEY,            -- the catalogue id (assets/question-catalog.json)
  subject TEXT NOT NULL,
  kind TEXT NOT NULL,             -- 'example' | 'check' | 'quiz'
  status TEXT NOT NULL,           -- 'verified' | 'checked' | 'disagree' | 'failed'
  key TEXT,                       -- the bank's answer letter (multiple choice)
  ai_key TEXT,                    -- the letter the solution reached
  note TEXT,                      -- the checker's notes, or why it failed
  tries INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_night_items_status ON night_items(status, subject);

CREATE TABLE night_runs (
  day TEXT PRIMARY KEY,           -- the night, by the Cameroon date it started
  started_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0,
  disagree INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  stopped TEXT                    -- why it stopped early, if it did
);
