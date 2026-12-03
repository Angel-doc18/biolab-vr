-- Study timetables a parent (or a teacher who follows their own child) sets
-- for a linked child, the sessions the child sits from them, and the alerts
-- already sent (each one once).

CREATE TABLE study_slots (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL,         -- who set it (any linked parent may change it)
  student_id TEXT NOT NULL,
  days TEXT NOT NULL,              -- JSON list of week days, 1 = Monday ... 7 = Sunday
  start TEXT NOT NULL,             -- 'HH:MM', Cameroon time
  minutes INTEGER NOT NULL,
  subject TEXT NOT NULL,
  mcq INTEGER NOT NULL DEFAULT 0,      -- multiple choice questions to answer
  written INTEGER NOT NULL DEFAULT 0,  -- written (structured) questions to answer
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_study_slots_student ON study_slots(student_id);

CREATE TABLE study_sessions (
  id TEXT PRIMARY KEY,
  slot_id TEXT,                    -- null for a session the student starts alone
  student_id TEXT NOT NULL,
  day TEXT NOT NULL,               -- 'YYYY-MM-DD', Cameroon time
  subject TEXT NOT NULL,
  questions TEXT NOT NULL,         -- JSON, as the student saw them
  answers TEXT,
  marks TEXT,
  score INTEGER,
  report TEXT,                     -- JSON { topics, weak, strong, advice }
  started_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE INDEX idx_study_sessions_student ON study_sessions(student_id, started_at);
CREATE UNIQUE INDEX idx_study_sessions_slot_day ON study_sessions(slot_id, day) WHERE slot_id IS NOT NULL;

CREATE TABLE study_alerts (
  slot_id TEXT NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,              -- 'start' (to the child) | 'missed' (to the parents)
  sent_at INTEGER NOT NULL,
  PRIMARY KEY (slot_id, day, kind)
);
