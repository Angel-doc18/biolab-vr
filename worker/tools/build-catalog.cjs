// Builds the question catalogue for the night engine: every question the app
// can send to the board (each lesson's worked examples, each lesson's check,
// each topic's quiz), written exactly as the app writes it (the same stable
// shuffle of the options), with the bank's own answer letter and explanation.
// The night engine solves and checks them and keeps the answers, so the board
// opens at once and works offline.
//
//   cd <app> && NODE_PATH=node_modules node worker/tools/build-catalog.cjs worker/assets/question-catalog.json
const Module = require('module');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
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
  if (/^(react-native|expo-|@react-native|react$)/.test(request) || /[\\/]ui[\\/]/.test(request)) return {};
  return load0(request, parent, isMain);
};
const need = (p) => require(path.join(APP, p));
const { units } = need('src/data/units.js');
const { OPEN_SUBJECTS } = need('src/data/subjects.js');
const { lessonsFor, plain } = need('src/data/lessons.js');

// the app's stable shuffle (src/lib/tutorContext.js), so the text matches
function shuffled(list, seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h ^ i, 16777619) >>> 0;
    const j = h % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const choice = (q) => {
  const order = shuffled(q.a, q.q);
  return { text: `${q.q}\n${order.map((t, i) => `${'ABCD'[i]}. ${t}`).join('\n')}`.trim(), key: 'ABCD'[order.indexOf(q.a[0])] };
};

const open = new Set(OPEN_SUBJECTS.map((s) => s.id));
const items = new Map();
const add = (subject, form, unitId, kind, text, extra = {}) => {
  const t = String(text || '').trim();
  if (t.length < 3) return;
  const id = crypto.createHash('sha1').update(`${subject}\n${t.replace(/\s+/g, ' ').toLowerCase()}`).digest('hex').slice(0, 20);
  if (!items.has(id)) items.set(id, { id, subject, form: form || null, unit: unitId, kind, text: t, ...extra });
};
for (const u of units.filter((x) => open.has(x.subject))) {
  for (const l of lessonsFor(u.id)) {
    for (const e of l.examples || []) add(u.subject, u.form, u.id, 'example', plain(e.q), { model: (e.steps || []).map(plain).join(' ').slice(0, 1500) });
    if (l.check?.q && l.check?.a?.length) {
      const c = choice(l.check);
      add(u.subject, u.form, u.id, 'check', c.text, { key: c.key, why: plain(l.check.why || '') });
    }
  }
  for (const q of u.quiz || []) {
    if (!q.q || !q.a?.length) continue;
    const c = choice(q);
    add(u.subject, u.form, u.id, 'quiz', c.text, { key: c.key, why: plain(q.why || '') });
  }
}
const list = [...items.values()];

// every lesson, for the lesson writer: its text, and how complete it is
const lessons = [];
for (const u of units.filter((x) => open.has(x.subject))) {
  for (const l of lessonsFor(u.id)) {
    if (lessons.some((x) => x.id === l.id)) continue;
    const body = (l.body || []).map(plain);
    lessons.push({
      id: l.id,
      unit: u.id,
      unitTitle: u.title?.en || u.title || u.id,
      subject: u.subject,
      form: u.form || null,
      title: l.title,
      paragraphs: body.length,
      chars: body.join(' ').length,
      examples: (l.examples || []).length,
      terms: (l.terms || []).length,
      lesson: l,
    });
  }
}
fs.writeFileSync(path.join(path.dirname(process.argv[2]), 'lesson-catalog.json'), JSON.stringify({ built: new Date().toISOString(), lessons }));
console.log(`lessons: ${lessons.length}, of which short (under 1,800 characters or no worked example): ${lessons.filter((x) => x.chars < 1800 || !x.examples).length}`);
fs.mkdirSync(path.dirname(process.argv[2]), { recursive: true });
fs.writeFileSync(process.argv[2], JSON.stringify({ built: new Date().toISOString(), items: list }));
const by = list.reduce((a, x) => ((a[x.kind] = (a[x.kind] || 0) + 1), a), {});
console.log(`catalogue: ${list.length} questions (${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(', ')}), ${(fs.statSync(process.argv[2]).size / 1024 / 1024).toFixed(1)} MB`);
