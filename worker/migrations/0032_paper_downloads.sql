-- Downloading GCE past papers: 50 FCFA a paper. Papers are bought as credits
-- (mobile money takes at least 100 FCFA, so 2 or more at a time; partner
-- earnings can pay for one); one credit unlocks one paper's PDFs for good,
-- its solutions and marking guide included.
CREATE TABLE paper_credits (
  user_id TEXT PRIMARY KEY,
  credits INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE TABLE paper_unlocks (
  user_id TEXT NOT NULL,
  paper_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, paper_id)
);
-- the paper a purchase was made for: unlocked as soon as it is paid
CREATE TABLE payment_papers (
  payment_id TEXT PRIMARY KEY,
  paper_id TEXT NOT NULL
);
