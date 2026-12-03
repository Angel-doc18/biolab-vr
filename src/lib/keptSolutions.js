// The solutions the night engine solved and checked for the app's own
// questions (lesson examples, lesson checks, topic quizzes), kept on the
// phone per subject. The board looks here first: the solution opens at once,
// with no AI request, and works without internet. Downloaded with the offline
// pack (Me, Downloads and storage).
import { Platform } from 'react-native';
import { get } from '../api/client';

const norm = (q) => String(q || '').replace(/\s+/g, ' ').trim().toLowerCase();
const loaded = new Map(); // subject -> Map(question -> solution)

function fileOf(subject) {
  const { Directory, File, Paths } = require('expo-file-system');
  const dir = new Directory(Paths.document, 'solutions');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, `${subject}.json`);
}

async function load(subject) {
  if (loaded.has(subject)) return loaded.get(subject);
  let map = new Map();
  if (Platform.OS !== 'web') {
    try {
      const f = fileOf(subject);
      if (f.exists) map = new Map(JSON.parse(await f.text()).items.map((x) => [x.q, x.s]));
    } catch {
      // nothing kept yet
    }
  }
  loaded.set(subject, map);
  return map;
}

// The kept solution of a question, or null (never uses the network).
export async function keptSolution(subject, question) {
  if (!subject || !question) return null;
  return (await load(subject)).get(norm(question)) || null;
}

// Downloads a subject's kept solutions (the phone only; the web asks the
// server, which answers kept solutions at once anyway). Returns how many.
export async function downloadSolutions(subject) {
  if (Platform.OS === 'web') return 0;
  const r = await get(`/v1/night/pack?subject=${encodeURIComponent(subject)}`, { timeout: 120000 });
  const f = fileOf(subject);
  if (f.exists) f.delete();
  f.create();
  await f.write(JSON.stringify({ at: Date.now(), items: r.items }));
  loaded.set(subject, new Map(r.items.map((x) => [x.q, x.s])));
  return r.count;
}
