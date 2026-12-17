// GCE past papers on the phone. A paper is downloaded once as a pack (the
// questions as printed, every solution worked out step by step, the answer
// letters and the page photos) and kept: on a phone as a file in the app's
// documents, on the web in storage. After that, reading it, solving it on the
// board, marking multiple choice and making the PDFs need no internet and no
// AI. A kept paper is fetched again only when it was changed (its version).
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE, get } from '../api/client';

const LIST = 'k8:past:list'; // the last list seen, for browsing offline
const INDEX = 'k8:past:index'; // { [id]: { version, savedAt, size } }
const web = Platform.OS === 'web';

function folder() {
  const { Directory, Paths } = require('expo-file-system');
  const dir = new Directory(Paths.document, 'past-papers');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}
const fileOf = (id) => {
  const { File } = require('expo-file-system');
  return new File(folder(), `${id}.json`);
};

const readJson = async (key, fallback) => {
  try {
    const v = await AsyncStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key, value) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});

export const keptIndex = () => readJson(INDEX, {});

async function readPack(id) {
  try {
    if (!web) {
      const f = fileOf(id);
      return f.exists ? JSON.parse(await f.text()) : null;
    }
    return readJson(`k8:past:pack:${id}`, null);
  } catch {
    return null;
  }
}

async function keepPack(pack) {
  const text = JSON.stringify(pack);
  let kept = false;
  try {
    if (!web) {
      const f = fileOf(pack.id);
      if (f.exists) f.delete();
      f.create();
      await f.write(text);
      kept = true;
    } else {
      // the web keeps the paper without its page photos (storage is small)
      await AsyncStorage.setItem(`k8:past:pack:${pack.id}`, JSON.stringify({ ...pack, pages: [] }));
      kept = true;
    }
  } catch {
    kept = false;
  }
  if (kept) {
    const idx = await keptIndex();
    idx[pack.id] = { version: pack.version, savedAt: Date.now(), size: text.length };
    await writeJson(INDEX, idx);
  }
  return kept;
}

export async function forgetPack(id) {
  try {
    if (!web) {
      const f = fileOf(id);
      if (f.exists) f.delete();
    } else await AsyncStorage.removeItem(`k8:past:pack:${id}`);
  } catch {
    // already gone
  }
  const idx = await keptIndex();
  delete idx[id];
  await writeJson(INDEX, idx);
}

// The papers this person can see: from the server when online (and kept for
// later), else the last list seen. Each says whether it is on the phone.
export async function listPapers() {
  let papers;
  let offline = false;
  try {
    papers = (await get('/v1/past')).papers;
    writeJson(LIST, papers);
  } catch (e) {
    papers = await readJson(LIST, null);
    if (!papers) throw e;
    offline = true;
  }
  const idx = await keptIndex();
  return { offline, papers: papers.map((p) => ({ ...p, kept: Boolean(idx[p.id]), stale: Boolean(idx[p.id] && idx[p.id].version !== p.version) })) };
}

// The whole paper: the kept copy (fetched again only when it changed), or
// fetched and kept. Works offline once the paper has been opened.
export async function openPaper(id, version) {
  const idx = await keptIndex();
  const kept = idx[id] ? await readPack(id) : null;
  if (kept && (version == null || kept.version === version)) return kept;
  try {
    const { pack } = await get(`/v1/past/${id}/pack`, { timeout: 60000 });
    await keepPack(pack);
    return pack;
  } catch (e) {
    if (kept) return kept; // offline: the copy on the phone
    throw e;
  }
}

// A GCE paper kept as its printed pages: read in the app only (never saved on
// the phone). The server gives the size of each page and a signed link for
// them that lasts a few hours; the same link is used again while it lasts, so
// pages already seen come from the reader's cache.
const views = new Map();
export async function openDocument(id) {
  const kept = views.get(id);
  if (kept && kept.until > Date.now()) return kept.view;
  const v = await get(`/v1/past/${id}/view`);
  const view = { paper: v.paper, pages: v.pages.map((p) => ({ ...p, src: `${API_BASE}${v.base}${p.n}` })) };
  views.set(id, { view, until: Date.now() + Math.max(0, (v.expiresIn || 0) - 900) * 1000 });
  return view;
}

// ---------- using a paper, offline ----------
export const optionLetter = (o, i) => /^\s*\(?([A-E])\b/i.exec(o)?.[1]?.toUpperCase() || 'ABCDE'[i];
export const optionText = (o) => String(o).replace(/^\s*\(?[A-E]\s*[).:\-–]?\s*/i, '');

// The question as printed, as one text (for the board, the PDFs and marking).
export function questionText(q) {
  return [
    q.text,
    ...(q.parts || []).map((pt) => `(${pt.label}) ${pt.text}${pt.marks ? ` [${pt.marks} mark${pt.marks > 1 ? 's' : ''}]` : ''}`),
    ...(q.kind === 'mcq' ? q.options : []),
  ]
    .filter(Boolean)
    .join('\n');
}

// Multiple choice marked on the phone: { score, total, results: { [qid]: { chosen, key, right } } }
export function markChoices(pack, answers) {
  const results = {};
  let score = 0;
  let total = 0;
  for (const q of pack.questions.filter((x) => x.kind === 'mcq' && x.key)) {
    total += 1;
    const chosen = answers[q.id] || null;
    const right = chosen === q.key;
    if (right) score += 1;
    results[q.id] = { chosen, key: q.key, right };
  }
  return { score, total, results };
}

// The paper as the study PDFs take it ('test': the questions only; 'full':
// every solution; 'guide': answers and marking guides).
export function pdfArgs(pack, variant, lang) {
  return {
    title: pack.title,
    lang,
    variant,
    who: pack.teacher ? `${lang === 'fr' ? 'Ajouté par' : 'Added by'} ${pack.teacher}` : null,
    messages: pack.questions.map((q) => ({
      role: 'assistant',
      kind: 'solution',
      body: { ...(q.solution || { steps: [], answer: '' }), label: q.label, key: q.key || null, held: !!q.held, question: `${questionText(q)}${q.diagram ? `\n${lang === 'fr' ? '(Le schéma est dans l’application Klass8.)' : '(The diagram is in the Klass8 app.)'}` : ''}` },
    })),
  };
}

// A page photo as an image source.
export const pageImage = (pack, n) => {
  const pg = (pack.pages || []).find((x) => x.n === n);
  return pg ? { uri: `data:${pg.mime};base64,${pg.data}` } : null;
};
