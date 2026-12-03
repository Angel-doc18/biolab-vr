// The night engine in the console (how far it is, switch, the answers that
// need a person) and the kept solutions for a phone to take offline.
import { HttpError, now, ok, readJson } from '../lib/http.js';
import { requireAccess, requireUser } from '../lib/auth.js';
import { publicAdmin, requireAdmin } from '../lib/adminAuth.js';
import { loadSettings, saveSettings } from '../lib/settings.js';
import { isSubjectId } from '../lib/subjects.js';
import { catalogKey, loadCatalog, nightReport, nightTick, workOn } from '../lib/night.js';

const owner = async (request, env) => {
  const a = await requireAdmin(request, env);
  if (!publicAdmin(a).can.owner) throw new HttpError(403, 'Only the founder or the CTO can change the night engine.', 'forbidden');
  return a;
};

// GET /v1/admin/night
export async function report(request, env) {
  await requireAdmin(request, env);
  await loadSettings(env);
  return ok(await nightReport(env));
}

// PUT /v1/admin/night { on?, cap? }
export async function settings(request, env) {
  const a = await owner(request, env);
  const b = await readJson(request);
  const f = {};
  if ('on' in b) f.night_engine = b.on ? 'on' : 'off';
  if ('cap' in b) f.night_cap = String(Math.max(0, Math.min(2000, Math.round(Number(b.cap) || 0))));
  if (Object.keys(f).length) await saveSettings(env, f, a.id || 'operator');
  return ok(await nightReport(env));
}

// POST /v1/admin/night/run   a few questions now (to see it work)
export async function runNow(request, env) {
  await owner(request, env);
  await loadSettings(env);
  const run = await nightTick(env, now(), { force: true });
  return ok({ run, ...(await nightReport(env)) });
}

// POST /v1/admin/night/items/:id { right: 'bank' | 'ai' }   a set-aside answer decided by a person
export async function decide(request, env, id) {
  await owner(request, env);
  const item = loadCatalog().byId.get(id);
  if (!item) throw new HttpError(404, 'Question not found.', 'not_found');
  const b = await readJson(request);
  const right = b.right === 'ai' ? 'ai' : 'bank';
  // the bank is right: solved again to reach its answer; the AI is right: kept,
  // and marked so the bank's answer is corrected in the next app update
  const out = await workOn(env, right === 'bank' ? { ...item, text: `${item.text}\n\n(The correct option is ${item.key}.)`, key: null } : { ...item, key: null });
  if (right === 'bank') {
    // kept under the question as students send it (without the hint)
    const kept = await env.DB.prepare('SELECT body FROM ai_explanations WHERE key = ?').bind(await catalogKey(item.subject, 'en', `${item.text}\n\n(The correct option is ${item.key}.)`)).first();
    if (kept) await env.DB.prepare('INSERT OR REPLACE INTO ai_explanations (key, kind, body, created_at) VALUES (?, ?, ?, ?)').bind(await catalogKey(item.subject, 'en', item.text), 'solve', kept.body, now()).run();
  }
  await env.DB.prepare('UPDATE night_items SET status = ?, note = ?, updated_at = ? WHERE id = ?').bind(right === 'bank' ? 'verified' : 'bank_wrong', out.note, now(), id).run();
  return ok(await nightReport(env));
}

// GET /v1/night/pack?subject=   every kept solution of a subject, for the phone
export async function pack(request, env) {
  const user = await requireUser(request, env);
  requireAccess(user, env);
  const subject = new URL(request.url).searchParams.get('subject') || '';
  if (!isSubjectId(subject)) throw new HttpError(400, 'Choose a subject.', 'invalid_input');
  const { results } = await env.DB.prepare("SELECT id FROM night_items WHERE subject = ? AND status IN ('verified', 'checked', 'bank_wrong')").bind(subject).all();
  const { byId } = loadCatalog();
  const items = [];
  for (const r of results) {
    const item = byId.get(r.id);
    if (!item) continue;
    const row = await env.DB.prepare('SELECT body FROM ai_explanations WHERE key = ?').bind(await catalogKey(subject, 'en', item.text)).first();
    if (row) items.push({ q: item.text.replace(/\s+/g, ' ').trim().toLowerCase(), s: JSON.parse(row.body) });
  }
  return ok({ subject, lang: 'en', count: items.length, items });
}
