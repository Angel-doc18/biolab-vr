-- Links to the payment page (klass8.com/pay#...). A link says who is being
-- paid for, so the person paying does not log in. Only its hash is kept.
-- for_id: the child a parent tapped "Pay" for (ticked first on the page).
CREATE TABLE pay_links (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  for_id TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_pay_links_user ON pay_links(user_id);
CREATE INDEX idx_pay_links_expires ON pay_links(expires_at);
