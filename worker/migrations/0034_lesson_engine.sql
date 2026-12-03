-- The lesson engine. At night it writes lessons (fuller versions of the
-- app's lessons; new lessons for the francophone programme, technical streams
-- and new subjects, from the official programmes uploaded in the console), a
-- second pass checks each one, and a person approves it before students see
-- it. Approved lessons reach phones as packs (no app update needed).

-- What to write: a lesson to complete, or a new one from a programme objective.
CREATE TABLE lesson_targets (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,              -- 'expand' | 'new'
  subject TEXT NOT NULL,
  class_name TEXT,                 -- 'Form 3', 'Upper Sixth', '3e', 'Tle' ...
  lang TEXT NOT NULL DEFAULT 'en',
  unit_id TEXT,                    -- the topic (an app topic, or a new one)
  unit_title TEXT,
  lesson_id TEXT,                  -- the lesson to complete, or the new lesson's id
  title TEXT NOT NULL,
  objective TEXT,                  -- what the official programme asks
  source TEXT,                     -- where the objective comes from
  priority INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'todo', -- 'todo' | 'drafted' | 'done' | 'failed'
  tries INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_lesson_targets_status ON lesson_targets(status, priority);

-- A lesson written by the engine, waiting for a person (or decided).
CREATE TABLE lesson_drafts (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  subject TEXT NOT NULL,
  class_name TEXT,
  lang TEXT NOT NULL DEFAULT 'en',
  unit TEXT,                       -- JSON: a new topic to add, when there is one
  body TEXT NOT NULL,              -- JSON: the lesson in the app's own format
  check_notes TEXT,
  status TEXT NOT NULL,            -- 'checked' | 'flagged' | 'approved' | 'rejected'
  decided_by TEXT,
  decided_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_lesson_drafts_status ON lesson_drafts(status, subject);

-- Official programmes uploaded by the founder or the CTO (the text read from them).
CREATE TABLE programmes (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  class_name TEXT NOT NULL,
  lang TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  targets INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at INTEGER NOT NULL
);

-- Each subject's approved lessons, versioned so phones fetch a new pack.
CREATE TABLE content_versions (
  subject TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Official sites watched each week; a change is summarised for the owners.
CREATE TABLE research_sources (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  label TEXT,
  last_hash TEXT,
  last_checked INTEGER,
  last_changed INTEGER,
  summary TEXT,
  error TEXT,
  created_at INTEGER NOT NULL
);
