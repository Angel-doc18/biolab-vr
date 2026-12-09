-- The videos page of the public website (klass8.com/videos): the walkthroughs
-- made by the Studio, with their views, likes, downloads and comments.
-- A video is added by studio/server/publish-video.sh (worker/tools/video-publish.mjs);
-- its files are served by the website from /media/videos/.
CREATE TABLE IF NOT EXISTS public_videos (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT 'everyone',
  lang TEXT NOT NULL DEFAULT 'en',
  seconds INTEGER NOT NULL DEFAULT 0,
  bytes INTEGER NOT NULL DEFAULT 0,
  chapters TEXT NOT NULL DEFAULT '[]',
  position INTEGER NOT NULL DEFAULT 100,
  hidden INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  published_at INTEGER NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  downloads INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0
);

-- one row per viewer (a random id kept in the viewer's browser, stored hashed)
CREATE TABLE IF NOT EXISTS video_views (
  slug TEXT NOT NULL,
  viewer TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (slug, viewer)
);

CREATE TABLE IF NOT EXISTS video_likes (
  slug TEXT NOT NULL,
  viewer TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (slug, viewer)
);

CREATE TABLE IF NOT EXISTS video_comments (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  viewer TEXT NOT NULL,
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS video_comments_slug ON video_comments (slug, hidden, created_at);
