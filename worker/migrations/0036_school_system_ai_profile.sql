-- The school system is its own choice, apart from the app's language: a French
-- speaker can be in an anglophone school and the other way round. The
-- language only translates the app's text.
--   school_system: 'anglophone' (Form 1 to Upper Sixth, GCE) or 'francophone'
--   (6e to Terminale, BEPC, Probatoire, Baccalauréat); NULL until chosen.
ALTER TABLE users ADD COLUMN school_system TEXT;

-- Existing accounts keep what they had: a student by their class; a parent by
-- their child's class; anyone else by the language they chose (which used to
-- decide it). Everyone can change it in Me.
UPDATE users SET school_system = 'francophone' WHERE role = 'student' AND class_name IN ('6e', '5e', '4e', '3e', '2nde', '1re', 'Tle');
UPDATE users SET school_system = 'anglophone' WHERE role = 'student' AND school_system IS NULL AND class_name IS NOT NULL AND class_name != '';
UPDATE users SET school_system = (
  SELECT CASE WHEN k.class_name IN ('6e', '5e', '4e', '3e', '2nde', '1re', 'Tle') THEN 'francophone' ELSE 'anglophone' END
  FROM parent_links l JOIN users k ON k.id = l.student_id
  WHERE l.parent_id = users.id AND k.class_name IS NOT NULL AND k.class_name != ''
  ORDER BY l.created_at LIMIT 1
) WHERE role = 'parent' AND school_system IS NULL;
UPDATE users SET school_system = CASE WHEN lang = 'fr' THEN 'francophone' ELSE 'anglophone' END WHERE role != 'student' AND school_system IS NULL;

-- What the AI knows about a person, so it can help them as they are and
-- describe them when asked: notes it writes from their chats (how they learn,
-- what they ask about, what they find hard, what they want), and their last
-- questions to the tutor (the tutor's chats stay on the phone). The person can
-- read it and clear it from their account.
CREATE TABLE IF NOT EXISTS ai_profiles (
  user_id TEXT PRIMARY KEY,
  notes TEXT NOT NULL DEFAULT '',          -- short notes in plain sentences
  recent TEXT NOT NULL DEFAULT '[]',       -- JSON: the last questions to the tutor [{ q, at }]
  seen INTEGER NOT NULL DEFAULT 0,         -- messages taken into the notes so far
  updated_at INTEGER NOT NULL DEFAULT 0    -- when the notes were last written
);
