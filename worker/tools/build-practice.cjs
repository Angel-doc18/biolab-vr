// Builds the Klass8 practice papers from the app's own questions (no AI):
//   Paper 1: numbered sets of the subject's multiple-choice questions (50, or
//     the subject's count), options shuffled (the bank keeps the right answer
//     first), each with its explanation as the worked solution.
//   Paper 2: numbered sets of the subject's structured questions, each with
//     its mark scheme as the solution and marking guide (and the app's own
//     diagram where the question has one).
// The sets are the same every time (a fixed shuffle), so a set keeps its
// questions. Writes practice-papers.json for tools/load-practice.mjs.
//
//   cd <app> && NODE_PATH=node_modules node worker/tools/build-practice.cjs out.json
const Module = require('module');
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const APP = path.resolve(__dirname, '..', '..');
const orig = Module._extensions['.js'];
Module._extensions['.js'] = function (mod, filename) {
  if (!filename.startsWith(path.join(APP, 'src'))) return orig(mod, filename);
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), { babelrc: false, configFile: false, filename, plugins: ['@babel/plugin-transform-modules-commonjs'] });
  mod._compile(code, filename);
};
const load0 = Module._load;
Module._load = function (request, parent, isMain) {
  if (/\.(png|jpe?g|webp|mp3|glb|gif|svg)$/i.test(request)) return { uri: request };
  if (/^(react-native|expo-|@react-native|react$)/.test(request)) return {};
  return load0(request, parent, isMain);
};
const need = (p) => require(path.join(APP, p));
const { units } = need('src/data/units.js');
const { SUBJECTS } = need('src/data/subjects.js');
const P2 = need('src/data/paper2.js');

const YEAR = 2026;
const MAX_SETS = 10;
const LETTERS = 'ABCDE';

// a fixed pseudo-random order (mulberry32), seeded from a name
function rng(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffled = (list, r) => list.map((x) => [r(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const clean = (t) => String(t || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

function mcqQuestion(q, n, r) {
  const order = shuffled(q.a.map((_, i) => i), r);
  const options = order.map((i, k) => `${LETTERS[k]}. ${clean(q.a[i])}`);
  const key = LETTERS[order.indexOf(0)];
  const right = clean(q.a[0]);
  const why = clean(q.why);
  return {
    n,
    label: String(n),
    kind: 'mcq',
    body: { text: clean(q.q), options, marks: 1, page: null, parts: [] },
    key,
    solution: {
      interpretation: '',
      concepts: [],
      steps: [
        { board: clean(q.q), why: '', say: clean(q.q) },
        { board: `${key}. ${right}`, why, say: `The answer is ${key}: ${right}. ${why}` },
      ],
      answer: `${key}. ${right}`,
      mistakes: [],
      realLife: '',
      check: '',
      similar: '',
    },
  };
}

function structuredQuestion(q, n) {
  const parts = q.parts.map((pt) => ({ label: pt.label, text: clean(pt.prompt), marks: pt.marks }));
  const guide = q.parts.flatMap((pt) => pt.scheme.map((s) => ({ point: `(${pt.label}) ${clean(s.point)}`, marks: s.marks })));
  return {
    n,
    label: String(n),
    kind: 'structured',
    body: { text: clean(q.stem), parts, options: [], marks: parts.reduce((a, pt) => a + pt.marks, 0), page: null, figure: Boolean(q.figure), diagram: q.figure || null },
    key: null,
    solution: {
      interpretation: q.hint ? clean(q.hint) : '',
      concepts: [],
      steps: q.parts.map((pt) => ({
        board: [`(${pt.label}) ${clean(pt.title)}`, ...pt.scheme.slice(0, 4).map((s) => `- ${clean(s.point)}`)].join('\n'),
        why: `${pt.marks} mark${pt.marks > 1 ? 's' : ''}: one for each point.`,
        say: `Part ${pt.label}, ${clean(pt.title)}. ${pt.scheme.map((s) => clean(s.point)).join('. ')}.`,
      })),
      answer: q.parts.map((pt) => `(${pt.label}) ${pt.scheme.map((s) => clean(s.point)).join('; ')}`).join('\n'),
      mistakes: [],
      realLife: '',
      check: '',
      similar: '',
      markingGuide: guide,
    },
  };
}

const papers = [];
for (const s of SUBJECTS.filter((x) => x.available)) {
  // Paper 1: the subject's multiple-choice questions, without repeats
  if (s.p1) {
    const seen = new Set();
    const pool = [];
    for (const u of units.filter((x) => x.subject === s.id)) {
      for (const q of u.quiz || []) {
        const k = clean(q.q).toLowerCase();
        if (!q.a || q.a.length < 2 || seen.has(k)) continue;
        seen.add(k);
        pool.push(q);
      }
    }
    const count = s.p1.count || 50;
    const r = rng(`${s.id}:p1`);
    const all = shuffled(pool, r);
    const sets = Math.min(MAX_SETS, Math.floor(all.length / count));
    for (let k = 0; k < sets; k++) {
      papers.push({
        id: `k8p-${s.id}-p1-s${k + 1}`,
        subject: s.id,
        level: s.level,
        paper: 1,
        set: k + 1,
        title: `Klass8 Practice Paper 1, Set ${k + 1}`,
        minutes: s.p1.minutes || 90,
        questions: all.slice(k * count, (k + 1) * count).map((q, i) => mcqQuestion(q, i + 1, r)),
      });
    }
  }
  // Paper 2: the structured questions, a paper's worth at a time (Section A first)
  const bank = P2.bankFor(s.id);
  if (bank.length && s.p2) {
    const size = s.p2.groups ? 6 : Math.max(4, (s.p2.a || 3) + (s.p2.b?.offered || 2));
    const ordered = [...bank.filter((q) => q.section === 'A'), ...bank.filter((q) => q.section !== 'A')];
    const r = rng(`${s.id}:p2`);
    const mixed = shuffled(ordered, r);
    const sets = Math.max(1, Math.min(MAX_SETS, Math.floor(mixed.length / size)));
    for (let k = 0; k < sets; k++) {
      const qs = mixed.slice(k * size, (k + 1) * size);
      if (qs.length < 3) break;
      papers.push({
        id: `k8p-${s.id}-p2-s${k + 1}`,
        subject: s.id,
        level: s.level,
        paper: 2,
        set: k + 1,
        title: `Klass8 Practice Paper 2, Set ${k + 1}`,
        minutes: s.p2.minutes || 150,
        questions: qs.map((q, i) => structuredQuestion(q, i + 1)),
      });
    }
  }
}

const out = process.argv[2] || 'practice-papers.json';
fs.writeFileSync(out, JSON.stringify({ year: YEAR, papers }));
const byPaper = (n) => papers.filter((p) => p.paper === n).length;
console.log(`${papers.length} practice papers (${byPaper(1)} Paper 1, ${byPaper(2)} Paper 2), ${papers.reduce((a, p) => a + p.questions.length, 0)} questions, ${(fs.statSync(out).size / 1024 / 1024).toFixed(1)} MB -> ${out}`);
