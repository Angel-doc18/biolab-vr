-- GCE past papers. Added by Klass8 (the CTO, for everyone) or by a teacher
-- (for their own classes): pages are photographed or a PDF/Word file is sent,
-- the AI finds the questions, each question is solved once (step by step,
-- checked by an examiner) and stored, and the app downloads the whole paper
-- once to use it offline: no AI request to read, solve on the board, mark
-- multiple choice or make the PDFs.
CREATE TABLE past_papers (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,           -- the app's subject id (biology, a-physics, ...)
  level TEXT NOT NULL,             -- 'O' | 'A'
  year INTEGER NOT NULL,
  paper INTEGER NOT NULL,          -- 1 (multiple choice), 2 (structured), 3 (practical)
  session TEXT,                    -- e.g. 'June'
  title TEXT NOT NULL,
  minutes INTEGER,
  owner_kind TEXT NOT NULL,        -- 'klass8' | 'teacher'
  owner_id TEXT NOT NULL,          -- the admin or the teacher who added it
  class_ids TEXT,                  -- a teacher's paper: JSON list of the classes that see it
  rights TEXT,                     -- what the person publishing it confirmed, with who and when
  status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'published'
  job TEXT,                        -- the running job: JSON { kind, done, total, error, at }
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_past_papers_list ON past_papers(status, subject, year);
CREATE INDEX idx_past_papers_owner ON past_papers(owner_kind, owner_id);

CREATE TABLE past_questions (
  id TEXT PRIMARY KEY,
  paper_id TEXT NOT NULL,
  n INTEGER NOT NULL,              -- the order in the paper
  label TEXT NOT NULL,             -- as printed: '1', '2(b)'
  kind TEXT NOT NULL,              -- 'mcq' | 'structured'
  body TEXT NOT NULL,              -- JSON { text, options, marks, page }
  answer_key TEXT,                 -- multiple choice: the letter
  solution TEXT,                   -- JSON: the solution as the board shows it
  solved_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_past_questions_paper ON past_questions(paper_id, n);

-- The photographed pages (their figures and diagrams stay with the paper).
CREATE TABLE past_pages (
  paper_id TEXT NOT NULL,
  n INTEGER NOT NULL,
  mime TEXT NOT NULL,
  data TEXT NOT NULL,              -- base64
  created_at INTEGER NOT NULL,
  PRIMARY KEY (paper_id, n)
);

-- Text read from a PDF or Word file sent for the paper.
CREATE TABLE past_sources (
  id TEXT PRIMARY KEY,
  paper_id TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_past_sources_paper ON past_sources(paper_id);
