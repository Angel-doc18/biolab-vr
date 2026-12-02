// The Video Studio in the admin console. The Studio (its own containers, no
// internet) and the API share two folders on the server, nothing else:
//   STUDIO_QUEUE  job files (the console writes requests, the Studio writes progress)
//   STUDIO_OUT    finished files (read-only here), never under a public folder
// Owners (the CEO and the CTO) use it and may grant it to other admins. Files
// are served only through short-lived signed links (with Range, for the
// player), and only from inside the job's own folder: anything else is refused.
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { adminNotice, publicAdmin, requireAdmin } from '../lib/adminAuth.js';
import { signJwt, verifyJwt } from '../lib/crypto.js';
import { HttpError, json, readJson } from '../lib/http.js';
import { sendEmail } from '../lib/mail.js';
import { loadSettings, saveSettings, setting } from '../lib/settings.js';
import { aiChat } from '../lib/llm.js';

const QUEUE = () => process.env.STUDIO_QUEUE || '/studio/queue';
const OUT = () => process.env.STUDIO_OUT || '/studio/out';
const MAX_WAITING = 20;
const KEEP_DAYS = 7;
const LINK_TTL = 15 * 60;
const TYPES = { mp4: 'video/mp4', jpg: 'image/jpeg', srt: 'text/plain; charset=utf-8', md: 'text/markdown; charset=utf-8', json: 'application/json' };

const installed = () => existsSync(QUEUE());
const readJob = (id) => {
  const f = join(QUEUE(), `${id}.json`);
  if (!/^[a-z0-9-]{6,80}$/.test(id) || !existsSync(f)) throw new HttpError(404, 'No such video.', 'not_found');
  return JSON.parse(readFileSync(f, 'utf8'));
};
function writeJob(job) {
  const f = join(QUEUE(), `${job.id}.json`);
  writeFileSync(`${f}.api.tmp`, JSON.stringify(job, null, 2));
  renameSync(`${f}.api.tmp`, f);
}
const allJobs = () =>
  installed()
    ? readdirSync(QUEUE())
        .filter((f) => f.endsWith('.json') && !['settings.json', 'catalogue.json', 'features.json'].includes(f))
        .map((f) => {
          try {
            return JSON.parse(readFileSync(join(QUEUE(), f), 'utf8'));
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a, b) => b.createdAt - a.createdAt)
    : [];
const readOr = (f, d) => {
  try {
    return JSON.parse(readFileSync(join(QUEUE(), f), 'utf8'));
  } catch {
    return d;
  }
};
const studioSettings = () => ({ window: [22, 4], daily: true, lang: 'en', ...readOr('settings.json', {}) });

const grants = () => {
  try {
    return JSON.parse(setting('studio_grants') || '[]');
  } catch {
    return [];
  }
};
// Owners always; other admins when an owner granted it.
async function requireStudio(request, env, { owner = false } = {}) {
  const admin = await requireAdmin(request, env);
  await loadSettings(env);
  const pub = publicAdmin(admin);
  if (pub.can.owner) return { admin, owner: true };
  if (owner || !grants().includes(admin.id)) throw new HttpError(403, 'Only the founder or the CTO can use the Studio, or an admin they allowed.', 'forbidden');
  return { admin, owner: false };
}

const view = (j) => ({
  ...j,
  daysLeft: j.status === 'ready' && j.finishedAt && !j.keep ? Math.max(0, Math.ceil((j.finishedAt + KEEP_DAYS * 86400_000 - Date.now()) / 86400_000)) : null,
});

// GET /v1/admin/studio
export async function overview(request, env) {
  const { admin, owner } = await requireStudio(request, env);
  const out = { installed: installed(), owner, catalogue: readOr('catalogue.json', []), settings: studioSettings(), jobs: allJobs().map(view), estimate: { en: '45 to 75 minutes for one video in both formats', fr: '45 à 75 minutes pour une vidéo dans les deux formats' } };
  if (owner) {
    const { results } = await env.DB.prepare("SELECT id, name, role FROM admins WHERE disabled = 0 AND role NOT IN ('ceo', 'cto') ORDER BY name").all();
    const g = grants();
    out.admins = results.map((a) => ({ id: a.id, name: a.name, granted: g.includes(a.id) }));
  }
  out.me = admin.name;
  return json(out);
}

// A request in plain words -> the app's benefits to show, in order (the AI
// may only choose from the Studio's feature list; without it the Studio
// matches the words itself).
async function chooseFeatures(env, prompt, seconds) {
  const features = readOr('features.json', []);
  if (!features.length) return null;
  const most = Math.max(2, Math.min(features.length, Math.round((seconds - 27) / 8.8)));
  try {
    const r = await aiChat(env, {
      fast: true,
      json: true,
      maxTokens: 300,
      temperature: 0,
      patience: 15_000,
      messages: [
        { role: 'system', content: `You plan a short promotional video for Klass8, a study app for secondary schools in Cameroon. Choose which app features the video shows, in the best order, from this list only (id: what it shows): ${features.map((f) => `${f.id}: ${f.headline}`).join('; ')}. Choose about ${most} (never more than ${features.length}). Put what the request asks for first. Answer only JSON: {"features": ["id", ...]}.` },
        { role: 'user', content: prompt },
      ],
    });
    const ids = JSON.parse(String(r.text).replace(/^[^{]*/, '').replace(/[^}]*$/, '')).features;
    const ok = [...new Set((Array.isArray(ids) ? ids : []).filter((id) => features.some((f) => f.id === id)))].slice(0, features.length);
    return ok.length >= 2 ? ok : null;
  } catch {
    return null;
  }
}

// POST /v1/admin/studio/jobs { topic, lang, formats, runNow, keep }
//   or { prompt, kind: 'commercial' | 'tutorial', duration (seconds), lang, formats, runNow, keep }
export async function requestJob(request, env) {
  const { admin, owner } = await requireStudio(request, env);
  if (!installed()) throw new HttpError(503, 'The Studio is not installed on the server yet.', 'unavailable');
  const b = await readJson(request);
  const catalogue = readOr('catalogue.json', []);
  const prompt = String(b.prompt || '').trim().slice(0, 600);
  let spec = null;
  let topic;
  if (prompt) {
    const seconds = Math.max(20, Math.min(180, Number(b.duration) || 60));
    if (b.kind === 'tutorial') {
      // tutorials follow a real flow of the app: the closest one is used
      topic = catalogue.find((t) => t.kind === 'tutorial');
      if (!topic) throw new HttpError(400, 'No tutorial can be made yet.', 'invalid_input');
    } else {
      topic = { id: 'commercial-custom', kind: 'commercial', title: { en: prompt.slice(0, 80), fr: prompt.slice(0, 80) } };
      spec = { id: 'commercial-custom', prompt, duration: seconds, features: await chooseFeatures(env, prompt, seconds) };
    }
  } else topic = catalogue.find((t) => t.id === b.topic);
  if (!topic) throw new HttpError(400, 'Choose a video from the list, or describe the video you want.', 'invalid_input');
  const lang = ['en', 'fr'].includes(b.lang) ? b.lang : 'en';
  const formats = (Array.isArray(b.formats) ? b.formats : ['tiktok', 'youtube']).filter((f) => ['tiktok', 'youtube'].includes(f));
  if (!formats.length) throw new HttpError(400, 'Choose TikTok, YouTube or both.', 'invalid_input');
  if (allJobs().filter((j) => j.status === 'waiting').length >= MAX_WAITING) throw new HttpError(400, `There are already ${MAX_WAITING} videos waiting. Wait for some to be made first.`, 'limit');
  const id = `${new Date().toISOString().slice(0, 10)}-${topic.id}-${lang}-${crypto.randomUUID().slice(0, 6)}`;
  const job = { id, kind: topic.kind, topic: topic.id, title: topic.title?.[lang] || topic.id, lang, formats, status: 'waiting', runNow: Boolean(b.runNow && owner), keep: Boolean(b.keep && owner), requestedBy: admin.name, createdAt: Date.now() };
  if (spec) job.spec = spec;
  if (prompt) job.prompt = prompt;
  writeJob(job);
  return json({ job: view(job) }, 201);
}

// POST /v1/admin/studio/jobs/:id/now   (owners: start it now, outside the night window)
export async function runNow(request, env, id) {
  await requireStudio(request, env, { owner: true });
  const job = readJob(id);
  if (job.status !== 'waiting') throw new HttpError(400, 'Only a waiting video can be started.', 'invalid_state');
  writeJob({ ...job, runNow: true });
  return json({ ok: true });
}

// POST /v1/admin/studio/jobs/:id/cancel
export async function cancel(request, env, id) {
  await requireStudio(request, env);
  const job = readJob(id);
  if (job.status !== 'waiting') throw new HttpError(400, 'Only a waiting video can be cancelled.', 'invalid_state');
  writeJob({ ...job, status: 'cancelled', finishedAt: Date.now() });
  return json({ ok: true });
}

// DELETE /v1/admin/studio/jobs/:id   (a finished, failed or cancelled video and its files)
export async function remove(request, env, id) {
  await requireStudio(request, env);
  const job = readJob(id);
  if (['waiting', 'running'].includes(job.status)) throw new HttpError(400, job.status === 'running' ? 'This video is being made. Wait until it ends.' : 'Cancel it first.', 'invalid_state');
  // the files are the Studio's: a marker asks it to delete them; here the job leaves the list
  writeJob({ ...job, status: 'deleted', deleteFiles: true, deletedAt: Date.now() });
  return json({ ok: true });
}

// PUT /v1/admin/studio/jobs/:id/keep { keep }   (owners: keep a video for good, or let it expire)
export async function keep(request, env, id) {
  await requireStudio(request, env, { owner: true });
  const job = readJob(id);
  const b = await readJson(request);
  writeJob({ ...job, keep: Boolean(b.keep) });
  return json({ ok: true });
}

// PUT /v1/admin/studio/settings { window: [from, to], daily, lang }   (owners)
export async function saveStudioSettings(request, env) {
  await requireStudio(request, env, { owner: true });
  const b = await readJson(request);
  const s = studioSettings();
  if (Array.isArray(b.window) && b.window.length === 2 && b.window.every((h) => Number.isInteger(h) && h >= 0 && h <= 23)) s.window = b.window;
  if (typeof b.daily === 'boolean') s.daily = b.daily;
  if (['en', 'fr'].includes(b.lang)) s.lang = b.lang;
  writeFileSync(join(QUEUE(), 'settings.json'), JSON.stringify(s, null, 2));
  return json({ settings: s });
}

// PUT /v1/admin/studio/grants { adminId, on }   (owners)
export async function setGrant(request, env) {
  const { admin } = await requireStudio(request, env, { owner: true });
  const b = await readJson(request);
  const row = await env.DB.prepare('SELECT id FROM admins WHERE id = ?').bind(String(b.adminId || '')).first();
  if (!row) throw new HttpError(404, 'No such admin.', 'not_found');
  const g = new Set(grants());
  if (b.on) g.add(row.id);
  else g.delete(row.id);
  await saveSettings(env, { studio_grants: JSON.stringify([...g]) }, admin.id);
  return json({ ok: true });
}

// GET /v1/admin/studio/jobs/:id/link?file=<key>[&download=1] -> a signed link for 15 minutes
export async function link(request, env, id) {
  await requireStudio(request, env);
  const job = readJob(id);
  const key = new URL(request.url).searchParams.get('file') || '';
  const name = job.files?.[key];
  if (job.status !== 'ready' || !name) throw new HttpError(404, 'This file is not available.', 'not_found');
  const token = await signJwt({ sub: id, f: name, kind: 'studio' }, env.JWT_SECRET, LINK_TTL);
  return json({ url: `/v1/studio/file/${token}`, expiresIn: LINK_TTL });
}

// GET /v1/studio/file/:token   (no session: the token is the permission; Range for the player)
export async function file(request, env, token) {
  const claims = await verifyJwt(token, env.JWT_SECRET).catch(() => null);
  if (!claims || claims.kind !== 'studio' || !/^[a-z0-9-]{6,80}$/.test(claims.sub || '') || !/^[\w.-]{1,120}$/.test(claims.f || '')) throw new HttpError(404, 'Not found.', 'not_found');
  const dir = resolve(OUT(), claims.sub);
  const path = resolve(dir, claims.f);
  if (!path.startsWith(dir + sep) || !existsSync(path)) throw new HttpError(404, 'Not found.', 'not_found');
  const size = statSync(path).size;
  const type = TYPES[claims.f.split('.').pop()] || 'application/octet-stream';
  const url = new URL(request.url);
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=600', 'x-content-type-options': 'nosniff' };
  if (url.searchParams.get('download')) headers['content-disposition'] = `attachment; filename="${claims.f}"`;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    let end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
    headers['content-length'] = String(end - start + 1);
    return new Response(Readable.toWeb(createReadStream(path, { start, end })), { status: 206, headers });
  }
  headers['content-length'] = String(size);
  return new Response(Readable.toWeb(createReadStream(path)), { status: 200, headers });
}

// Every few minutes (server/main.js): owners hear about each finished video
// once (a notice in the console and an email to owners whose login is an
// email address). Never able to fail the video.
export async function studioWatch(env) {
  if (!installed()) return;
  const done = allJobs().filter((j) => j.status === 'ready' && !existsSync(join(QUEUE(), `${j.id}.told`)));
  if (!done.length) return;
  const { results: owners } = await env.DB.prepare("SELECT id, name, login FROM admins WHERE disabled = 0 AND role IN ('ceo', 'cto')").all();
  for (const j of done) {
    writeFileSync(join(QUEUE(), `${j.id}.told`), String(Date.now()));
    const title = `Video ready: ${j.title || j.topic} (${j.lang === 'fr' ? 'French' : 'English'})`;
    const body = `Made in ${Math.round((j.finishedAt - j.startedAt) / 60000)} minutes. Open Studio in the admin console to watch it and download it. It is kept for ${KEEP_DAYS} days.`;
    for (const o of owners) {
      await adminNotice(env, o.id, 'studio', title, body);
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.login || '')) {
        await sendEmail(env, { to: o.login, toName: o.name, subject: `Klass8 Studio: ${title}`, html: `<p>${title}.</p><p>${body}</p>`, text: `${title}.\n\n${body}` }).catch((e) => console.error('studio email', e?.message));
      }
    }
  }
}

export function ensureStudioDirs() {
  try {
    if (process.env.STUDIO_QUEUE) mkdirSync(QUEUE(), { recursive: true });
  } catch {}
}
export const _test = { view, studioSettings, rmSync };
