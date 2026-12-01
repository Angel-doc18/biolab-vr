-- Reminders and emails.
-- last_seen_at: when the account last used the app (any signed-in request,
--   written at most every 30 minutes), for "we have not seen you" reminders.
-- email_reminders: 0 when the person turned reminder emails off (Settings, or
--   the link in a reminder). Emails about the account itself still go.
-- mail_log: every email Klass8 sends to a user, so the same reminder is never
--   sent twice and a daily cap keeps under the sender's limit.
ALTER TABLE users ADD COLUMN last_seen_at INTEGER;
ALTER TABLE users ADD COLUMN email_reminders INTEGER NOT NULL DEFAULT 1;
UPDATE users SET last_seen_at = updated_at WHERE last_seen_at IS NULL;

CREATE TABLE mail_log (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  way TEXT,
  sent_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, ref)
);
CREATE INDEX idx_mail_log_sent ON mail_log(sent_at);
