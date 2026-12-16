-- A short note shown with a paper kept as printed pages: what kind of paper it
-- is when certain ("Multiple choice", "Practical, Group 1", "Papers 1 and 3"),
-- '' when not shown, NULL for the O Level papers (the app names their kind).
ALTER TABLE past_papers ADD COLUMN doc_note TEXT;
