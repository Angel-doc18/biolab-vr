// Reads the app's own data (subjects, units, lessons) so the demo seed can
// write progress that matches real lesson and unit ids. Same loader as
// worker/tools/build-practice.cjs: the app's source is compiled on the fly,
// assets and native modules are stubbed.
//   node studio/demo/appdata.cjs out.json      (from the app's root, NODE_PATH=node_modules)
const Module = require('module');
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const APP = path.resolve(__dirname, '..', '..');
const orig = Module._extensions['.js'];
Module._extensions['.js'] = function (mod, filename) {
  if (!filename.startsWith(path.join(APP, 'src'))) return orig(mod, filename);
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), { babelrc: false, configFile: false, filename, plugins: ['@babel/plugin-transform-modules-commonjs', ['@babel/plugin-transform-react-jsx', { runtime: 'classic' }]] });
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
const { lessonIdsFor } = need('src/data/lessons.js');
const { LABS } = need('src/data/labs.js');

const open = new Set(OPEN_SUBJECTS.map((s) => s.id));
const out = {
  labs: LABS.map((l) => ({ id: l.id, subject: l.subject, title: l.title?.en || l.title || l.id })),
  subjects: OPEN_SUBJECTS.map((s) => ({ id: s.id, level: s.level, en: s.en, fr: s.fr })),
  units: units
    .filter((u) => open.has(u.subject))
    .map((u) => ({ id: u.id, subject: u.subject, form: u.form || null, title: u.title?.en || u.title || u.id, lessons: lessonIdsFor(u.id), questions: (u.quiz || u.questions || []).length })),
};
fs.writeFileSync(process.argv[2], JSON.stringify(out));
console.log(`subjects ${out.subjects.length}, units ${out.units.length}, lessons ${out.units.reduce((a, u) => a + u.lessons.length, 0)}`);
