// The videos page of the public website (klass8.com/videos): the list of
// videos with their views, likes, downloads and comments. No account needed.
// A viewer is a random id kept in the viewer's browser; only its hash is kept.
// Admins hide a video or delete a comment from the app (Studio tab).
import { HttpError, clientIp, limit, now, ok, readJson } from '../lib/http.js';
import { sha256, uuid } from '../lib/crypto.js';
import { bool, int, str } from '../lib/validate.js';
import { requireAdmin, requireAdminCan } from '../lib/adminAuth.js';

const VIEWER = /^[A-Za-z0-9_-]{16,64}$/;
const VIEW_AGAIN = 6 * 3600_000; // a viewer counts again after six hours
const COMMENTS_AN_HOUR = 6; // per network address

async function viewerOf(request, raw) {
  const id = typeof raw === 'string' && VIEWER.test(raw) ? raw : `ip:${clientIp(request)}`;
  return (await sha256(`video-viewer:${id}`)).slice(0, 32);
}

async function videoOf(env, slug) {
  const v = await env.DB.prepare('SELECT slug FROM public_videos WHERE slug = ? AND hidden = 0').bind(slug).first();
  if (!v) throw new HttpError(404, 'This video is not on the site any more.', 'not_found');
  return v;
}

const pub = (v) => ({
  slug: v.slug,
  title: v.title,
  summary: v.summary,
  audience: v.audience,
  lang: v.lang,
  seconds: v.seconds,
  bytes: v.bytes,
  chapters: JSON.parse(v.chapters || '[]'),
  version: v.version,
  publishedAt: v.published_at,
  views: v.views,
  likes: v.likes,
  downloads: v.downloads,
  comments: v.comments || 0,
});

// GET /v1/videos?viewer=...
export async function listVideos(request, env) {
  const viewer = new URL(request.url).searchParams.get('viewer');
  const { results } = await env.DB.prepare(
    `SELECT v.*, (SELECT COUNT(*) FROM video_comments c WHERE c.slug = v.slug AND c.hidden = 0) AS comments
     FROM public_videos v WHERE v.hidden = 0 ORDER BY v.position, v.published_at DESC`
  ).all();
  let liked = [];
  if (viewer && VIEWER.test(viewer)) {
    const who = await viewerOf(request, viewer);
    liked = (await env.DB.prepare('SELECT slug FROM video_likes WHERE viewer = ?').bind(who).all()).results.map((r) => r.slug);
  }
  return ok({ videos: results.map(pub), liked });
}

// GET /v1/videos/:slug/comments?viewer=...
export async function listComments(request, env, slug) {
  await videoOf(env, slug);
  const viewer = new URL(request.url).searchParams.get('viewer');
  const who = viewer && VIEWER.test(viewer) ? await viewerOf(request, viewer) : null;
  const { results } = await env.DB.prepare('SELECT id, name, body, viewer, created_at FROM video_comments WHERE slug = ? AND hidden = 0 ORDER BY created_at DESC LIMIT 300').bind(slug).all();
  return ok({ comments: results.map((c) => ({ id: c.id, name: c.name, body: c.body, at: c.created_at, mine: who !== null && c.viewer === who })) });
}

// POST /v1/videos/:slug/view { viewer }
export async function countView(request, env, slug) {
  await limit(env.WRITE_LIMITER, `video-view:${clientIp(request)}`);
  await videoOf(env, slug);
  const b = await readJson(request, 1024);
  const who = await viewerOf(request, b.viewer);
  const t = now();
  const seen = await env.DB.prepare('SELECT at FROM video_views WHERE slug = ? AND viewer = ?').bind(slug, who).first();
  if (!seen || t - seen.at > VIEW_AGAIN) {
    await env.DB.prepare('INSERT INTO video_views (slug, viewer, at) VALUES (?, ?, ?) ON CONFLICT (slug, viewer) DO UPDATE SET at = excluded.at').bind(slug, who, t).run();
    await env.DB.prepare('UPDATE public_videos SET views = views + 1 WHERE slug = ?').bind(slug).run();
  }
  const v = await env.DB.prepare('SELECT views FROM public_videos WHERE slug = ?').bind(slug).first();
  return ok({ views: v.views });
}

// POST /v1/videos/:slug/like { viewer, on }
export async function setLike(request, env, slug) {
  await limit(env.WRITE_LIMITER, `video-like:${clientIp(request)}`);
  await videoOf(env, slug);
  const b = await readJson(request, 1024);
  if (typeof b.viewer !== 'string' || !VIEWER.test(b.viewer)) throw new HttpError(400, 'Reload the page and try again.', 'invalid_input');
  const on = bool(b.on, 'on');
  const who = await viewerOf(request, b.viewer);
  if (on) await env.DB.prepare('INSERT INTO video_likes (slug, viewer, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(slug, who, now()).run();
  else await env.DB.prepare('DELETE FROM video_likes WHERE slug = ? AND viewer = ?').bind(slug, who).run();
  await env.DB.prepare('UPDATE public_videos SET likes = (SELECT COUNT(*) FROM video_likes WHERE slug = ?) WHERE slug = ?').bind(slug, slug).run();
  const v = await env.DB.prepare('SELECT likes FROM public_videos WHERE slug = ?').bind(slug).first();
  return ok({ likes: v.likes, liked: on });
}

// POST /v1/videos/:slug/download
export async function countDownload(request, env, slug) {
  await limit(env.WRITE_LIMITER, `video-download:${clientIp(request)}`);
  await videoOf(env, slug);
  await env.DB.prepare('UPDATE public_videos SET downloads = downloads + 1 WHERE slug = ?').bind(slug).run();
  const v = await env.DB.prepare('SELECT downloads FROM public_videos WHERE slug = ?').bind(slug).first();
  return ok({ downloads: v.downloads });
}

// What a comment may not contain: links and phone numbers (the usual spam and scams).
function commentProblem(text) {
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|cm|info|biz|xyz|io|me|ly|link|site|online|top)\b/i.test(text)) return 'Links are not allowed in comments.';
  if (/(\d[\s.-]?){8,}/.test(text)) return 'Phone numbers are not allowed in comments. To reach Klass8, use the contact page.';
  return null;
}

// POST /v1/videos/:slug/comments { viewer, name, body }
export async function addComment(request, env, slug) {
  await limit(env.WRITE_LIMITER, `video-comment:${clientIp(request)}`, 'Please wait a moment before commenting again.');
  await videoOf(env, slug);
  const b = await readJson(request, 8 * 1024);
  if (typeof b.viewer !== 'string' || !VIEWER.test(b.viewer)) throw new HttpError(400, 'Reload the page and try again.', 'invalid_input');
  const name = str(b.name, 'Your name', { min: 2, max: 40 }).replace(/\s+/g, ' ');
  const body = str(b.body, 'Your comment', { min: 2, max: 1000 });
  const wrong = commentProblem(`${name} ${body}`);
  if (wrong) throw new HttpError(400, wrong, 'invalid_input');
  const ipHash = (await sha256(`video-ip:${clientIp(request)}`)).slice(0, 32);
  const t = now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM video_comments WHERE ip_hash = ? AND created_at > ?').bind(ipHash, t - 3600_000).first();
  if (recent.n >= COMMENTS_AN_HOUR) throw new HttpError(429, 'You have commented a lot in the last hour. Please come back later.', 'rate_limited');
  const who = await viewerOf(request, b.viewer);
  const same = await env.DB.prepare('SELECT id FROM video_comments WHERE slug = ? AND viewer = ? AND body = ?').bind(slug, who, body).first();
  if (same) throw new HttpError(400, 'You have already posted this comment.', 'invalid_input');
  const id = uuid();
  await env.DB.prepare('INSERT INTO video_comments (id, slug, name, body, viewer, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, slug, name, body, who, ipHash, t).run();
  return ok({ comment: { id, name, body, at: t, mine: true } });
}

// POST /v1/videos/:slug/comments/:id/delete { viewer }: a viewer removes their own comment
export async function deleteOwnComment(request, env, slug, id) {
  await limit(env.WRITE_LIMITER, `video-comment:${clientIp(request)}`);
  const b = await readJson(request, 1024);
  if (typeof b.viewer !== 'string' || !VIEWER.test(b.viewer)) throw new HttpError(400, 'Reload the page and try again.', 'invalid_input');
  const who = await viewerOf(request, b.viewer);
  const res = await env.DB.prepare('DELETE FROM video_comments WHERE id = ? AND slug = ? AND viewer = ?').bind(id, slug, who).run();
  if (!res.meta?.changes) throw new HttpError(404, 'This comment cannot be removed from here.', 'not_found');
  return ok({ deleted: true });
}

// ---------- admin ----------

// GET /v1/admin/videos: every video (hidden ones too) and the latest comments
export async function adminVideos(request, env) {
  await requireAdmin(request, env);
  const { results: videos } = await env.DB.prepare(
    `SELECT v.*, (SELECT COUNT(*) FROM video_comments c WHERE c.slug = v.slug) AS comments FROM public_videos v ORDER BY v.position, v.published_at DESC`
  ).all();
  const { results: comments } = await env.DB.prepare(
    `SELECT c.id, c.slug, c.name, c.body, c.created_at, v.title FROM video_comments c LEFT JOIN public_videos v ON v.slug = c.slug ORDER BY c.created_at DESC LIMIT 200`
  ).all();
  return ok({
    videos: videos.map((v) => ({ ...pub(v), hidden: Boolean(v.hidden), position: v.position })),
    comments: comments.map((c) => ({ id: c.id, slug: c.slug, title: c.title || c.slug, name: c.name, body: c.body, at: c.created_at })),
  });
}

// PUT /v1/admin/videos/:slug { hidden?, title?, summary?, position? }
export async function adminUpdateVideo(request, env, slug) {
  await requireAdminCan(request, env, 'system');
  const b = await readJson(request, 8 * 1024);
  const v = await env.DB.prepare('SELECT slug FROM public_videos WHERE slug = ?').bind(slug).first();
  if (!v) throw new HttpError(404, 'Unknown video.', 'not_found');
  const sets = [];
  const vals = [];
  if (b.hidden !== undefined) sets.push('hidden = ?'), vals.push(bool(b.hidden, 'hidden') ? 1 : 0);
  if (b.title !== undefined) sets.push('title = ?'), vals.push(str(b.title, 'Title', { min: 3, max: 120 }));
  if (b.summary !== undefined) sets.push('summary = ?'), vals.push(str(b.summary, 'Summary', { max: 600 }) || '');
  if (b.position !== undefined) sets.push('position = ?'), vals.push(int(b.position, 'Position', { min: 0, max: 1000 }));
  if (sets.length) await env.DB.prepare(`UPDATE public_videos SET ${sets.join(', ')} WHERE slug = ?`).bind(...vals, slug).run();
  return ok({ updated: true });
}

// DELETE /v1/admin/videos/comments/:id
export async function adminDeleteComment(request, env, id) {
  await requireAdmin(request, env);
  await env.DB.prepare('DELETE FROM video_comments WHERE id = ?').bind(id).run();
  return ok({ deleted: true });
}
