-- The in-app reminders the daily run has already given, so each is given once
-- (emails have their own log, mail_log).
CREATE TABLE reminder_log (
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, ref)
);
CREATE INDEX idx_reminder_log_at ON reminder_log(at);
