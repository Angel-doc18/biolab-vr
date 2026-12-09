// Adds a video to the videos page of the public website, or updates it (its
// views, likes, downloads and comments are kept). Run inside the API container
// by studio/server/publish-video.sh:
//   node /tmp/video-publish.mjs /tmp/video.json [/data/klass8.db]
// video.json: { slug, title, summary, audience, lang, seconds, bytes, chapters: [[seconds, title]], position }
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const v = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const db = new DatabaseSync(process.argv[3] || '/data/klass8.db');
db.exec('PRAGMA busy_timeout = 10000');
if (!/^[a-z0-9-]{2,60}$/.test(v.slug || '')) throw new Error('slug: lower-case letters, digits and dashes');
if (!v.title) throw new Error('title is required');
const chapters = (v.chapters || []).filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && typeof c[1] === 'string').map(([t, title]) => [Math.round(t), title.slice(0, 120)]);
db.prepare(
  `INSERT INTO public_videos (slug, title, summary, audience, lang, seconds, bytes, chapters, position, published_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
   ON CONFLICT (slug) DO UPDATE SET title = excluded.title, summary = excluded.summary, audience = excluded.audience, lang = excluded.lang,
     seconds = excluded.seconds, bytes = excluded.bytes, chapters = excluded.chapters, position = excluded.position, version = version + 1`
).run(v.slug, v.title.slice(0, 120), String(v.summary || '').slice(0, 600), v.audience || 'everyone', v.lang || 'en', Math.round(v.seconds || 0), Math.round(v.bytes || 0), JSON.stringify(chapters), v.position ?? 100, Date.now());
const row = db.prepare('SELECT slug, version, views, likes FROM public_videos WHERE slug = ?').get(v.slug);
console.log(`video ${row.slug}: version ${row.version}, ${row.views} views, ${row.likes} likes`);
