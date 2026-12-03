// Lessons from the lesson engine: the packs phones download (approved
// lessons, by subject), and the console (approving drafts, official
// programmes, official sites to watch).
import { HttpError, created, now, ok, readJson } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { publicAdmin, requireAdmin } from '../lib/adminAuth.js';
import { loadSettings, saveSettings, setting } from '../lib/settings.js';
import { isSubjectId } from '../lib/subjects.js';
import { uuid } from '../lib/crypto.js';
import { readDocument } from '../lib/docs.js';
import { lessonCatalog, lessonTick, programmeTargets, researchTick, seedTargets } from '../lib/lessonEngine.js';

const parse = (s, f = null) => {
  try {
    return s ? JSON.parse(s) : f;
  } catch {
    return f;
  }
};
const owner = async (request, env) => {
  const a = await requireAdmin(request, env);
  if (!publicAdmin(a).can.owner) throw new HttpError(403, 'Only the founder or the CTO can do this.', 'forbidden');
  return a;
};

// ---------- phones ----------
// GET /v1/content/manifest  -> each subject's pack version
export async function manifest(request, env) {
  await requireUser(request, env);
  const { results } = await env.DB.prepare('SELECT subject, version FROM content_versions').all();
  return ok({ versions: Object.fromEntries(results.map((r) => [r.subject, r.version])) });
}

// GET /v1/content/pack?subject=  -> the subject's approved lessons (and new topics)
export async function pack(request, env) {
  await requireUser(request, env);
  const subject = new URL(request.url).searchParams.get('subject') || '';
  if (!isSubjectId(subject)) throw new HttpError(400, 'Choose a subject.', 'invalid_input');
  const v = await env.DB.prepare('SELECT version FROM content_versions WHERE subject = ?').bind(subject).first();
  const { results } = await env.DB.prepare("SELECT body, unit FROM lesson_drafts WHERE subject = ? AND status = 'approved' ORDER BY decided_at").bind(subject).all();
  const units = new Map();
  const lessons = [];
  for (const r of results) {
    const l = parse(r.body);
    if (!l) continue;
    lessons.push(l);
    const u = parse(r.unit);
    if (u && !units.has(u.id)) units.set(u.id, u);
  }
  return ok({ subject, version: v?.version || 0, lessons, units: [...units.values()] });
}

// ---------- the console ----------
// GET /v1/admin/lessons
export async function overview(request, env) {
  await requireAdmin(request, env);
  await loadSettings(env);
  const { results: targets } = await env.DB.prepare('SELECT kind, status, COUNT(*) AS n FROM lesson_targets GROUP BY kind, status').all();
  const { results: drafts } = await env.DB.prepare(
    "SELECT id, kind, subject, class_name, lang, check_notes, status, created_at, json_extract(body, '$.title') AS title FROM lesson_drafts WHERE status IN ('checked', 'flagged') ORDER BY status DESC, created_at LIMIT 60"
  ).all();
  const { results: counts } = await env.DB.prepare('SELECT status, COUNT(*) AS n FROM lesson_drafts GROUP BY status').all();
  const { results: programmes } = await env.DB.prepare('SELECT id, subject, class_name, lang, name, targets, created_at FROM programmes ORDER BY created_at DESC LIMIT 50').all();
  const { results: sources } = await env.DB.prepare('SELECT * FROM research_sources ORDER BY created_at').all();
  return ok({
    on: setting('lesson_engine') !== 'off',
    lessonsInApp: lessonCatalog().lessons.length,
    targets,
    drafts,
    drafted: Object.fromEntries(counts.map((r) => [r.status, r.n])),
    programmes,
    sources,
  });
}

// GET /v1/admin/lessons/drafts/:id
export async function draft(request, env, id) {
  await requireAdmin(request, env);
  const d = await env.DB.prepare('SELECT * FROM lesson_drafts WHERE id = ?').bind(id).first();
  if (!d) throw new HttpError(404, 'Draft not found.', 'not_found');
  const target = await env.DB.prepare('SELECT objective, source, unit_title FROM lesson_targets WHERE id = ?').bind(d.target_id).first();
  return ok({ draft: { ...d, body: parse(d.body), unit: parse(d.unit), target } });
}

// POST /v1/admin/lessons/drafts/:id { decision: 'approve' | 'reject' }
export async function decide(request, env, id) {
  const a = await owner(request, env);
  const b = await readJson(request);
  const d = await env.DB.prepare('SELECT * FROM lesson_drafts WHERE id = ?').bind(id).first();
  if (!d) throw new HttpError(404, 'Draft not found.', 'not_found');
  const t = now();
  if (b.decision === 'approve') {
    await env.DB.batch([
      // a newer approved version of the same lesson replaces the older one
      env.DB.prepare("UPDATE lesson_drafts SET status = 'replaced', updated_at = ? WHERE status = 'approved' AND subject = ? AND json_extract(body, '$.id') = json_extract(?, '$.id')").bind(t, d.subject, d.body),
      env.DB.prepare("UPDATE lesson_drafts SET status = 'approved', decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?").bind(a.name || 'owner', t, t, id),
      env.DB.prepare("UPDATE lesson_targets SET status = 'done', updated_at = ? WHERE id = ?").bind(t, d.target_id),
      env.DB.prepare('INSERT INTO content_versions (subject, version, updated_at) VALUES (?, 1, ?) ON CONFLICT(subject) DO UPDATE SET version = version + 1, updated_at = excluded.updated_at').bind(d.subject, t),
    ]);
  } else {
    // written again on a later night (up to three times)
    await env.DB.batch([
      env.DB.prepare("UPDATE lesson_drafts SET status = 'rejected', decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?").bind(a.name || 'owner', t, t, id),
      env.DB.prepare("UPDATE lesson_targets SET status = CASE WHEN tries >= 2 THEN 'failed' ELSE 'todo' END, tries = tries + 1, updated_at = ? WHERE id = ?").bind(t, d.target_id),
    ]);
  }
  return overview(request, env);
}

// PUT /v1/admin/lessons { on }
export async function settings(request, env) {
  const a = await owner(request, env);
  const b = await readJson(request);
  if ('on' in b) await saveSettings(env, { lesson_engine: b.on ? 'on' : 'off' }, a.id || 'operator');
  return overview(request, env);
}

// POST /v1/admin/lessons/run   one lesson now (to see it work)
export async function runNow(request, env) {
  await owner(request, env);
  await loadSettings(env);
  await seedTargets(env);
  const r = await lessonTick(env, now(), { force: true });
  return ok({ run: r });
}

// POST /v1/admin/lessons/programmes { subject, className, lang, name, mime, base64 }
// The official programme of a class and subject: its text is read, then its
// objectives become lessons to write (francophone classes, technical streams,
// new subjects).
export async function addProgramme(request, env) {
  const a = await owner(request, env);
  const b = await readJson(request, 9 * 1024 * 1024);
  const subject = String(b.subject || '');
  if (!isSubjectId(subject)) throw new HttpError(400, 'Choose a subject.', 'invalid_input');
  const className = String(b.className || '').trim().slice(0, 30);
  if (!className) throw new HttpError(400, 'Write the class (for example Form 3 or 3e).', 'invalid_input');
  const lang = b.lang === 'fr' ? 'fr' : 'en';
  const data = typeof b.base64 === 'string' ? b.base64.replace(/\s+/g, '') : '';
  if (!data || data.length > 8_000_000) throw new HttpError(400, 'Send the programme as a PDF or Word file under 6 MB.', 'invalid_input');
  const doc = await readDocument(String(b.mime || ''), Buffer.from(data, 'base64'));
  const text = String(doc.text || '').trim();
  if (text.replace(/\s/g, '').length < 200) throw new HttpError(422, 'No text could be read from this file (it is probably a scan). Send the PDF with its text, or a Word file.', 'scanned');
  const p = { id: uuid(), subject, class_name: className, lang, name: String(b.name || 'Programme').slice(0, 120), text, created_by: a.name || 'owner', created_at: now() };
  await env.DB.prepare('INSERT INTO programmes (id, subject, class_name, lang, name, text, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(p.id, p.subject, p.class_name, p.lang, p.name, p.text, p.created_by, p.created_at).run();
  const n = await programmeTargets(env, p);
  return created({ programme: { id: p.id, subject, className, lang, name: p.name, targets: n } });
}

// POST /v1/admin/lessons/sources { url, label }  and  DELETE /v1/admin/lessons/sources/:id
export async function addSource(request, env) {
  await owner(request, env);
  const b = await readJson(request);
  const url = String(b.url || '').trim();
  if (!/^https?:\/\/[^\s/]+\.[^\s]+$/.test(url) || url.length > 400) throw new HttpError(400, 'Paste the full address of the page (https://...).', 'invalid_input');
  await env.DB.prepare('INSERT INTO research_sources (id, url, label, created_at) VALUES (?, ?, ?, ?)').bind(uuid(), url, String(b.label || '').slice(0, 120) || null, now()).run();
  return overview(request, env);
}
export async function removeSource(request, env, id) {
  await owner(request, env);
  await env.DB.prepare('DELETE FROM research_sources WHERE id = ?').bind(id).run();
  return overview(request, env);
}
// POST /v1/admin/lessons/sources/check   look at every site now
export async function checkSources(request, env) {
  await owner(request, env);
  await loadSettings(env);
  await researchTick(env, now(), { force: true });
  return overview(request, env);
}
