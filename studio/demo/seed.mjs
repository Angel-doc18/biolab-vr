// The demo database: a believable bilingual school in Buea with a teacher, a
// class of students, parents and real-looking progress, made through the
// API's own routes (so the data has exactly the shape the app expects), in a
// fresh file every time (so it is idempotent and dated today).
//
//   node studio/demo/seed.mjs <dataDir> <appdata.json> [practice-papers.json]
//
// appdata.json comes from studio/demo/appdata.cjs, practice-papers.json from
// worker/tools/build-practice.cjs. Each block is isolated: a failure is
// reported and the rest still runs. No real person, phone or email: every
// address ends in .test and nothing is ever sent from the demo.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKER = resolve(HERE, '..', '..', 'worker');
export const DEMO_PASSWORD = 'Klass8-demo-2026'; // a demo-only account password, never a real one

const DAY = 86_400_000;
const [dataDir, appdataFile, practiceFile] = process.argv.slice(2);
if (!dataDir || !appdataFile) {
  console.error('usage: node seed.mjs <dataDir> <appdata.json> [practice-papers.json]');
  process.exit(2);
}
process.env.DEMO_MODE = '1';

// ---------- a fresh database with the API's schema ----------
mkdirSync(dataDir, { recursive: true });
for (const f of readdirSync(dataDir)) if (/^klass8\.db/.test(f)) rmSync(join(dataDir, f));
const { D1 } = await import(join(WORKER, 'server', 'd1.js').replace(/\\/g, '/').replace(/^([A-Za-z]):/, 'file:///$1:'));
const DB = new D1(join(dataDir, 'klass8.db'));
DB.sqlite.exec('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)');
for (const name of readdirSync(join(WORKER, 'migrations')).filter((f) => f.endsWith('.sql')).sort()) {
  DB.sqlite.exec(readFileSync(join(WORKER, 'migrations', name), 'utf8'));
  DB.sqlite.prepare('INSERT INTO d1_migrations (name) VALUES (?)').run(name);
}

const toUrl = (p) => (process.platform === 'win32' ? `file:///${p.replace(/\\/g, '/')}` : p);
const worker = (await import(toUrl(join(WORKER, 'src', 'index.js')))).default;
const open = { limit: async () => ({ success: true }) };
const env = {
  DB,
  DATA_DIR: dataDir,
  DEMO_MODE: '1',
  JWT_SECRET: 'demo-only-signing-key-not-a-secret',
  AUTH_LIMITER: open,
  OTP_LIMITER: open,
  AI_LIMITER: open,
  WRITE_LIMITER: open,
  VOICE_LIMITER: open,
};
const ctx = { waitUntil: (p) => Promise.resolve(p).catch(() => {}), passThroughOnException() {} };

async function call(method, path, body, token) {
  const headers = { 'content-type': 'application/json', 'cf-connecting-ip': '10.0.0.2' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await worker.fetch(new Request(`http://demo-api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, ctx);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${json?.error || json?.raw || ''}`);
  return json;
}

const problems = [];
async function block(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    problems.push(`${name}: ${e.message}`);
    console.log(`FAIL ${name}: ${e.message}`);
  }
}

// a fixed random generator: the same school every time
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const app = JSON.parse(readFileSync(appdataFile, 'utf8'));
const NOW = Date.now();
const iso = (t) => {
  const x = new Date(t);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

// ---------- the people ----------
const FORMS = ['Form 1', 'Form 2', 'Form 3', 'Form 4', 'Form 5'];
const O_SCIENCE = ['biology', 'chemistry', 'physics', 'maths', 'english'];
const STUDENTS = [
  // the two students the videos follow (English and French)
  { key: 'student', name: 'Precious Tabi', lang: 'en', form: 'Form 5', strength: 0.82, streak: 12, active: 0.92 },
  { key: 'student_fr', name: 'Sandrine Mbarga', lang: 'fr', form: 'Form 5', strength: 0.78, streak: 9, active: 0.88 },
  ...[
    'Brandon Ngwa', 'Divine Fon', 'Michelle Atanga', 'Ibrahim Njoya', 'Blessing Eyong', 'Kelly Tamfu', 'Ruth Nkwenti', 'Emmanuel Achu',
    'Patrick Fouda', 'Gloria Ekane', 'Desmond Nformi', 'Faith Bih', 'Arnaud Tchinda', 'Laure Ngono', 'Ivan Che', 'Stephanie Ayuk',
    'Joel Mokake', 'Prisca Nchang', 'Yannick Abanda', 'Joyce Ewane', 'Elvis Kum', 'Doris Manga',
  ].map((name, i) => ({ key: `s${i}`, name, lang: i % 3 === 2 ? 'fr' : 'en', form: 'Form 5', strength: 0.45 + ((i * 37) % 50) / 100, streak: 1 + ((i * 7) % 9), active: 0.55 + ((i * 13) % 40) / 100 })),
  // the parents' younger children
  { key: 'ryan', name: 'Ryan Tabi', lang: 'en', form: 'Form 2', strength: 0.7, streak: 5, active: 0.8 },
  { key: 'junior_fr', name: 'Junior Mbarga', lang: 'fr', form: 'Form 2', strength: 0.66, streak: 4, active: 0.75 },
];
const TEACHERS = [
  { key: 'teacher', name: 'Clarisse Mbah', lang: 'en', subjects: ['biology', 'chemistry'], className: 'Form 5 Science A' },
  { key: 'teacher_fr', name: 'Esther Ngo Bassa', lang: 'fr', subjects: ['biology', 'chemistry'], className: 'Form 5 Sciences B' },
];
const PARENTS = [
  { key: 'parent', name: 'Jerome Tabi', lang: 'en', children: ['student', 'ryan'] },
  { key: 'parent_fr', name: 'Paul Mbarga', lang: 'fr', children: ['student_fr', 'junior_fr'] },
];
const people = {}; // key -> { id, token, ... }
let phoneNo = 670100100;
const emailOf = (key) => `${key.replace(/_/g, '.')}@demo.klass8.test`;

async function register(p, role) {
  const r = await call('POST', '/v1/auth/register', { name: p.name, phone: `+237${phoneNo++}`, email: emailOf(p.key), password: DEMO_PASSWORD, role, lang: p.lang });
  people[p.key] = { ...p, role, id: r.user.id, token: r.accessToken || r.token || r.access };
  if (!people[p.key].token) throw new Error(`no session in the register reply (${Object.keys(r).join(', ')})`);
}

// ---------- progress that looks lived-in ----------
function progressFor(p, seed) {
  const r = rng(seed);
  const level = 'O';
  const formIdx = FORMS.indexOf(p.form);
  const subjects = O_SCIENCE;
  const days = [];
  const minutes = {};
  for (let d = 44; d >= 0; d--) {
    const t = NOW - d * DAY;
    if (d < p.streak || r() < p.active) {
      days.push(iso(t));
      minutes[iso(t)] = Math.round(22 + r() * 48 + p.strength * 20);
    }
  }
  const quiz = {};
  const lessons = {};
  const unitMastery = {};
  let xp = 0;
  const unitsTaken = app.units.filter((u) => subjects.includes(u.subject) && u.form && FORMS.indexOf(u.form) >= 0 && FORMS.indexOf(u.form) <= formIdx);
  for (const u of unitsTaken) {
    const sameForm = FORMS.indexOf(u.form) === formIdx;
    // the class subject (biology) is well covered, so no unit sits at 0%
    const cover = u.subject === 'biology' ? 0.97 : sameForm ? 0.55 + p.strength * 0.35 : 0.85;
    if (r() > cover) continue;
    const best = Math.min(100, Math.round(48 + p.strength * 40 + r() * 18));
    const n = Math.max(4, u.questions || 8);
    const answers = {};
    for (let q = 0; q < n; q++) answers[q] = { ok: r() < best / 100, pick: 0 };
    quiz[u.id] = { answers, best, attempts: 1 + Math.floor(r() * 3) };
    xp += Object.values(answers).filter((a) => a.ok).length * 10;
    for (const l of u.lessons) {
      if (r() < 0.85) {
        lessons[l] = NOW - Math.floor(r() * 44) * DAY - Math.floor(r() * 8) * 3600_000;
        xp += 20;
      }
    }
    const read = u.lessons.length ? u.lessons.filter((l) => lessons[l]).length / u.lessons.length : 0;
    unitMastery[u.id] = Math.round(best * 0.7 + read * 100 * 0.3);
  }
  const labs = {};
  const labList = app.labs.filter((l) => subjects.includes(l.subject));
  const nLabs = 3 + Math.floor(r() * 5 + p.strength * 3);
  for (let i = 0; i < nLabs && i < labList.length; i++) {
    const l = labList[Math.floor(r() * labList.length)];
    labs[l.id] = { at: NOW - Math.floor(r() * 40) * DAY, result: 'done' };
    xp += 30;
  }
  const exams = [];
  const nExams = 4 + Math.floor(r() * 4);
  for (let i = 0; i < nExams; i++) {
    const subject = ['biology', 'chemistry', 'physics'][i % 3];
    const pct = Math.min(96, Math.round(44 + p.strength * 34 + i * 2.5 + r() * 10));
    const total = 50;
    exams.push({ id: `seed-${seed}-${i}`, kind: 'p1', subject, score: Math.round((pct / 100) * total), total, pct, secs: 2400 + Math.floor(r() * 1800), byUnit: {}, at: NOW - (nExams - i) * 4 * DAY - Math.floor(r() * DAY) });
  }
  const bySubject = {};
  for (const s of subjects) {
    const us = app.units.filter((u) => u.subject === s && u.form === p.form);
    const mastery = us.length ? Math.round(us.reduce((a, u) => a + (unitMastery[u.id] || 0), 0) / us.length) : 0;
    const mine = exams.filter((e) => e.subject === s);
    bySubject[s] = { mastery: Math.max(mastery, 18 + Math.round(p.strength * 30)), bestMock: mine.length ? Math.max(...mine.map((e) => e.pct)) : null, mocksDone: mine.length };
  }
  const minutesWeek = days.filter((d) => d >= iso(NOW - 6 * DAY)).reduce((a, d) => a + (minutes[d] || 0), 0);
  const data = { v: 2, xp, days, minutes, quiz, xpAwarded: {}, lessons, labs, workbook: [], exams, models: {}, bookmarks: {} };
  const masteryAll = Math.round(Object.values(bySubject).reduce((a, s) => a + s.mastery, 0) / subjects.length);
  const stats = {
    mastery: masteryAll,
    xp,
    streak: p.streak,
    labsDone: Object.keys(labs).length,
    mocksDone: exams.length,
    bestMock: Math.max(...exams.map((e) => e.pct)),
    minutesWeek: Math.min(10080, minutesWeek),
    lastActive: NOW - Math.floor(1 + r() * r() * 60) * 3600_000,
    // the server keeps 120 units: the class subject's are kept first
    unitMastery: Object.fromEntries(Object.entries(unitMastery).sort(([a], [b]) => (a.startsWith('bi-') ? 1 : 0) - (b.startsWith('bi-') ? 1 : 0)).slice(-120)),
    subjects: bySubject,
  };
  return { data, stats, subjects, level };
}

// ---------- the seed ----------
let schoolId = null;
const classes = {}; // teacher key -> { id, code }

await block('accounts', async () => {
  for (const t of TEACHERS) await register(t, 'teacher');
  for (const p of PARENTS) await register(p, 'parent');
  for (const s of STUDENTS) await register(s, 'student');
});

await block('school', async () => {
  const r = await call('POST', '/v1/schools', { name: 'Sunrise Bilingual College', town: 'Buea', region: 'South West' }, people.teacher.token);
  schoolId = r.school?.id || r.id;
});

await block('teacher profiles', async () => {
  for (const t of TEACHERS) {
    await call('PATCH', '/v1/me', { schoolId, schoolName: 'Sunrise Bilingual College', subjects: t.subjects, onboarded: true, lang: t.lang }, people[t.key].token);
  }
});

await block('student profiles', async () => {
  for (const s of STUDENTS) {
    const examYear = new Date(NOW).getFullYear() + (s.form === 'Form 5' ? 1 : 4);
    await call('PATCH', '/v1/me', { level: 'O', className: s.form, examYear, schoolId, schoolName: 'Sunrise Bilingual College', subjects: O_SCIENCE, targetGrade: 'A', dailyMinutes: 45, reminderTime: '18:00', onboarded: true, lang: s.lang }, people[s.key].token);
  }
});

await block('parent profiles', async () => {
  for (const p of PARENTS) await call('PATCH', '/v1/me', { onboarded: true, lang: p.lang, parentReportFreq: 'weekly' }, people[p.key].token);
});

await block('classes', async () => {
  for (const t of TEACHERS) {
    const r = await call('POST', '/v1/classes', { name: t.className, subject: 'biology' }, people[t.key].token);
    const c = r.class || r;
    classes[t.key] = { id: c.id, code: c.joinCode || c.join_code || c.code };
  }
  // each followed student sits in one class only (the other teacher's class has the rest)
  const inClassOf = (s, t) => !((s.key === 'student' && t.key === 'teacher_fr') || (s.key === 'student_fr' && t.key === 'teacher'));
  for (const s of STUDENTS.filter((x) => x.form === 'Form 5')) {
    for (const t of TEACHERS) if (inClassOf(s, t)) await call('POST', '/v1/classes/join', { code: classes[t.key].code }, people[s.key].token);
  }
});

await block('progress', async () => {
  let seed = 11;
  for (const s of STUDENTS) {
    const { data, stats } = progressFor(s, seed++);
    await call('PUT', '/v1/me/progress', { data, stats }, people[s.key].token);
    people[s.key].stats = stats;
  }
});

await block('assignments', async () => {
  const f5 = (subject) => app.units.filter((u) => u.subject === subject && u.form === 'Form 5');
  const bio = f5('biology');
  const chem = f5('chemistry');
  const work = [
    { kind: 'quiz', ref: bio[0]?.id, title: `Quiz: ${bio[0]?.title}`, dueInDays: 3 },
    { kind: 'quiz', ref: chem[1]?.id || chem[0]?.id, title: `Quiz: ${chem[1]?.title || chem[0]?.title}`, dueInDays: 5 },
    { kind: 'mock', ref: 'biology', title: 'Biology Paper 1 practice', dueInDays: 7 },
    { kind: 'lab', ref: app.labs.find((l) => l.subject === 'biology')?.id, title: `Practical: ${app.labs.find((l) => l.subject === 'biology')?.title}`, dueInDays: 10 },
  ].filter((w) => w.ref);
  const r = rng(99);
  for (const t of TEACHERS) {
    for (const [wi, w] of work.entries()) {
      const a = await call('POST', `/v1/classes/${classes[t.key].id}/assignments`, w, people[t.key].token);
      const id = a.assignment?.id || a.id;
      for (const s of STUDENTS.filter((x) => x.form === 'Form 5' && !((x.key === 'student' && t.key === 'teacher_fr') || (x.key === 'student_fr' && t.key === 'teacher')))) {
        // most of the class has done the older work, fewer the newest
        if (r() > 0.92 - wi * 0.12) continue;
        const score = Math.min(100, Math.round(40 + s.strength * 45 + r() * 15));
        await call('POST', `/v1/assignments/${id}/complete`, { score }, people[s.key].token);
      }
      // spread the dates: set a week ago, done over the days since
      DB.sqlite.prepare('UPDATE assignments SET created_at = ? WHERE id = ?').run(NOW - (8 - wi) * DAY, id);
      DB.sqlite.prepare('UPDATE assignment_done SET done_at = ? - (abs(random()) % ?) WHERE assignment_id = ?').run(NOW - 3600_000, (6 - wi) * DAY + 1, id);
    }
  }
});

await block('parents linked', async () => {
  for (const p of PARENTS) {
    for (const child of p.children) {
      const c = await call('POST', '/v1/parent/link-code', {}, people[child].token);
      await call('POST', '/v1/parent/link', { code: c.code }, people[p.key].token);
    }
  }
});

await block('full access', async () => {
  // a year of access for everyone, as a paid family pass would give
  DB.sqlite.prepare('UPDATE users SET pro_until = ?, phone_verified = 1').run(NOW + 330 * DAY);
  // accounts made weeks ago, not today
  const r = rng(5);
  for (const k of Object.keys(people)) DB.sqlite.prepare('UPDATE users SET created_at = ? WHERE id = ?').run(NOW - (60 + Math.floor(r() * 90)) * DAY, people[k].id);
});

await block('notifications', async () => {
  const add = DB.sqlite.prepare('INSERT INTO notifications (id, user_id, kind, title, body, data, read, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)');
  const items = {
    student: [
      ['assignment', 'New work from Mrs Mbah', 'Biology Paper 1 practice is due in 7 days.', 0, 2],
      ['reminder', 'Time to revise', 'You planned 45 minutes today. Keep your 12-day streak going.', 0, 20],
      ['report', 'Your week', 'You studied on 6 days this week. Well done.', 1, 50],
    ],
    student_fr: [
      ['assignment', 'Nouveau travail de Mme Ngo Bassa', 'L’épreuve 1 de biologie est à rendre dans 7 jours.', 0, 2],
      ['reminder', 'C’est l’heure de réviser', 'Vous avez prévu 45 minutes aujourd’hui. Gardez votre série de 9 jours.', 0, 20],
      ['report', 'Votre semaine', 'Vous avez étudié 6 jours cette semaine. Bravo.', 1, 50],
    ],
  };
  let n = 0;
  for (const [key, list] of Object.entries(items)) for (const [kind, title, body, read, hoursAgo] of list) add.run(`demo-n${n++}`, people[key].id, kind, title, body, read, NOW - hoursAgo * 3600_000);
});

await block('practice papers', async () => {
  if (!practiceFile || !existsSync(practiceFile)) throw new Error('no practice-papers.json given');
  DB.sqlite.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  execFileSync(process.execPath, [join(WORKER, 'tools', 'load-practice.mjs'), practiceFile, join(dataDir, 'klass8.db')], { stdio: 'pipe' });
});

await block('AI answers', async () => {
  // real AI answers to the questions and diagrams the films use (see worker/tools/ai-fill.mjs)
  const f = join(dirname(appdataFile), 'ai-fixtures.json');
  if (!existsSync(f)) return;
  const add = DB.sqlite.prepare('INSERT OR REPLACE INTO ai_explanations (key, kind, body, created_at) VALUES (?, ?, ?, ?)');
  for (const a of JSON.parse(readFileSync(f, 'utf8'))) add.run(a.key, a.kind, JSON.stringify(a.body), NOW);
});

DB.sqlite.exec('PRAGMA wal_checkpoint(TRUNCATE)');
const accounts = Object.fromEntries(Object.entries(people).filter(([k]) => /^(student|teacher|parent)(_fr)?$/.test(k)).map(([k, p]) => [k, { identifier: emailOf(k), password: DEMO_PASSWORD, name: p.name, lang: p.lang }]));
console.log(JSON.stringify({ ok: problems.length === 0, problems, accounts: Object.keys(accounts), students: STUDENTS.length }));
export { accounts };
process.exitCode = problems.length ? 1 : 0;
