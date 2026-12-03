// The lesson engine (night work, beside the question engine in night.js).
//   Completing lessons: each lesson of the app, shortest and exam classes
//   first, rewritten fuller (an introduction, every subtopic explained, worked
//   examples, key terms, a check question and a short quiz), keeping every
//   correct fact of the original.
//   New lessons: from the official programmes the founder or the CTO uploads
//   (francophone classes, technical streams, new subjects): each objective
//   becomes a lesson, so every lesson comes from a real programme.
// Each lesson is checked by a second, examiner pass (rewritten once with its
// notes), then waits for a person's approval in the console. Approved lessons
// reach phones as packs (routes/content.js). Original text only: never copied
// from a textbook or a past paper. Free AI keys only, one lesson at a time.
// Also: a weekly look at the official sites listed in the console, with a
// summary of what changed for the owners.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { now } from './http.js';
import { uuid } from './crypto.js';
import { setting, saveSettings } from './settings.js';
import { subjectTitle } from './subjects.js';
import { task } from './study.js';
import { adminNotice } from './adminAuth.js';

const FILE = fileURLToPath(new URL('../../assets/lesson-catalog.json', import.meta.url));
const TZ_MS = 3600_000;
const EXAM = new Set(['Form 5', 'Upper Sixth']);
const NEXT = new Set(['Form 4', 'Lower Sixth']);

let catalog = null;
export function lessonCatalog() {
  if (catalog) return catalog;
  if (!existsSync(FILE)) return (catalog = { lessons: [], byId: new Map() });
  const raw = JSON.parse(readFileSync(FILE, 'utf8'));
  return (catalog = { built: raw.built, lessons: raw.lessons, byId: new Map(raw.lessons.map((l) => [l.id, l])) });
}

const FRANCOPHONE = new Set(['6e', '5e', '4e', '3e', '2nde', '1re', 'Tle']);
const levelText = (className) => (className ? `${className}${FRANCOPHONE.has(className) ? ' (francophone subsystem of Cameroon)' : ' (anglophone subsystem of Cameroon)'}` : 'secondary school');
const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const plain = (s) => String(s || '').replace(/\*\*/g, '').replace(/\*([^*]+)\*/g, '$1');

// ---------- the work list ----------
// The app's lessons to complete, once: exam classes first, then the shortest.
export async function seedTargets(env) {
  const have = await env.DB.prepare("SELECT COUNT(*) AS n FROM lesson_targets WHERE kind = 'expand'").first();
  if (have.n) return 0;
  const { lessons } = lessonCatalog();
  const rank = (l) => (EXAM.has(l.form) ? 1 : NEXT.has(l.form) ? 2 : 3);
  const list = [...lessons].sort((a, b) => rank(a) - rank(b) || a.chars + a.examples * 400 - (b.chars + b.examples * 400));
  const t = now();
  for (let i = 0; i < list.length; i += 200) {
    await env.DB.batch(
      list.slice(i, i + 200).map((l, k) =>
        env.DB.prepare("INSERT INTO lesson_targets (id, kind, subject, class_name, lang, unit_id, unit_title, lesson_id, title, priority, status, created_at, updated_at) VALUES (?, 'expand', ?, ?, 'en', ?, ?, ?, ?, ?, 'todo', ?, ?)").bind(
          uuid(),
          l.subject,
          l.form,
          l.unit,
          l.unitTitle,
          l.id,
          l.title,
          rank(l) * 100000 + i + k,
          t,
          t
        )
      )
    );
  }
  return list.length;
}

// ---------- writing and checking a lesson ----------
const s = (n) => z.coerce.string().transform((v) => v.trim().slice(0, n));
const Choice = z.object({ q: s(700), a: z.array(s(300)).min(4).max(4), why: s(900).catch('') });
const Written = z.object({
  title: s(160),
  minutes: z.coerce.number().catch(8),
  tags: z.array(s(40)).catch([]).default([]),
  body: z.array(s(3000)).min(3).max(10),
  examples: z.array(z.object({ q: s(1500), steps: z.array(s(900)).min(1).max(10) })).catch([]).default([]),
  tip: s(900).catch(''),
  check: Choice,
  terms: z.array(z.array(s(500)).length(2)).catch([]).default([]),
  quiz: z.array(Choice).catch([]).default([]),
});
const Verdict = z.object({ ok: z.coerce.boolean().catch(false), problems: z.array(s(500)).catch([]).default([]) });

const WRITE_SYSTEM = (fr) => `You are a senior Cameroonian secondary school teacher and textbook author writing one lesson for Klass8, a study app used by students from Form 1 to Upper Sixth (and from 6e to Terminale in the francophone subsystem).
Rules:
- Write original text. Never copy a textbook, a website or an examination paper.
- Follow the official programme objective given, exactly at the class's level: simple words and everyday examples for junior classes, full and exact answers for examination classes.
- Use Cameroonian examples (crops, places, foods, everyday life) where they help.
- Only correct facts, with the terms examiners expect. If you are not sure of a fact, leave it out.
- ${fr ? 'Write in French, with the terms of the francophone programme (for example SVT, PCT).' : 'Write in English.'}
Structure (JSON):
- "body": 4 to 8 paragraphs. First an introduction that says what the lesson is about and why it matters; then one paragraph per subtopic. Mark key terms with **double asterisks** and scientific names with *single asterisks*. Lists inside a paragraph start each line with "- ".
- "examples": 1 to 3 worked examples (a question and its numbered steps) when the topic has calculations, drawings to describe or explanations to show; otherwise an empty list.
- "tip": how examiners mark this topic, in one or two sentences.
- "check": one multiple choice question on the lesson: 4 options with the CORRECT ONE FIRST, and "why".
- "terms": 4 to 8 key terms as [term, exact definition].
- "quiz": 3 to 5 more multiple choice questions, each with the CORRECT OPTION FIRST and "why".
- "minutes": reading time; "tags": 1 to 3 short tags.
Reply with JSON only: {"title": string, "minutes": number, "tags": [string], "body": [string], "examples": [{"q": string, "steps": [string]}], "tip": string, "check": {"q": string, "a": [string, string, string, string], "why": string}, "terms": [[string, string]], "quiz": [{"q": string, "a": [string, string, string, string], "why": string}]}`;

const CHECK_SYSTEM = `You are a chief examiner of the Cameroon secondary school examinations, checking a lesson before students see it. Look for: any factual error; anything above or below the class's level; parts of the objective left out; a check or quiz question whose FIRST option is not the correct answer, or with two correct options; anything that looks copied word for word from a textbook or exam paper; anything unsuitable for students.
Reply with JSON only: {"ok": boolean, "problems": [string]} (ok is true only when there is nothing to correct).`;

const lessonText = (l) =>
  [
    `Title: ${l.title}`,
    ...(l.body || []).map(plain),
    ...(l.examples || []).map((e) => `Worked example: ${plain(e.q)} ${(e.steps || []).map(plain).join(' ')}`),
    l.tip ? `Tip: ${plain(l.tip)}` : null,
    l.check ? `Check: ${l.check.q} (answer: ${l.check.a?.[0]})` : null,
    ...(l.terms || []).map((t) => `${t[0]}: ${t[1]}`),
    ...(l.quiz || []).map((q) => `Quiz: ${q.q} (answer: ${q.a?.[0]})`),
  ]
    .filter(Boolean)
    .join('\n');

async function write(env, target, original, notes) {
  const fr = target.lang === 'fr';
  const prompt = [
    `Subject: ${subjectTitle(target.subject)}. Class: ${levelText(target.class_name)}.`,
    target.unit_title ? `Topic: ${target.unit_title}.` : null,
    `Lesson: ${target.title}.`,
    target.objective ? `Official programme objective: ${target.objective}${target.source ? ` (${target.source})` : ''}.` : null,
    original
      ? `The lesson as it is now in the app. Write a fuller version of it: keep its title, every correct fact, term and example, and do not contradict it; add the introduction, explain each subtopic fully, and add the worked examples, terms and quiz.\n"""\n${lessonText(original).slice(0, 9000)}\n"""`
      : null,
    notes ? `An examiner checked a first version and found these problems. Write it again, correcting every one:\n- ${notes.join('\n- ')}` : null,
  ]
    .filter(Boolean)
    .join('\n\n');
  return task(env, { system: WRITE_SYSTEM(fr), prompt, schema: Written, maxTokens: 7000, reasoning: 'medium', hedge: false });
}

async function check(env, target, lesson) {
  const prompt = [`Subject: ${subjectTitle(target.subject)}. Class: ${levelText(target.class_name)}.`, target.objective ? `Programme objective: ${target.objective}` : null, `Lesson:\n"""\n${lessonText(lesson).slice(0, 12000)}\n"""`]
    .filter(Boolean)
    .join('\n\n');
  return task(env, { system: CHECK_SYSTEM, prompt, schema: Verdict, maxTokens: 2500, reasoning: 'medium', hedge: false });
}

// One lesson: written, checked, rewritten once with the examiner's notes if
// needed, then kept as a draft for a person ('checked', or 'flagged' with the
// notes still open).
export async function workOnLesson(env, target) {
  const original = target.kind === 'expand' ? lessonCatalog().byId.get(target.lesson_id)?.lesson : null;
  let w = await write(env, target, original, null);
  let v = await check(env, target, w);
  if (!v.ok && v.problems.length) {
    w = await write(env, target, original, v.problems);
    v = await check(env, target, w);
  }
  const lesson = {
    ...(original || {}),
    id: target.lesson_id,
    unit: target.unit_id,
    n: original?.n ?? null,
    title: original?.title || w.title,
    minutes: Math.max(3, Math.min(30, Math.round(w.minutes || 8))),
    paper: original?.paper || 'Class work',
    tags: w.tags.length ? w.tags : original?.tags || [],
    body: w.body,
    figure: original?.figure ?? null,
    examples: w.examples.length ? w.examples : original?.examples || [],
    tip: w.tip || original?.tip || '',
    check: w.check,
    terms: w.terms.length ? w.terms : original?.terms || [],
    quiz: w.quiz,
    by: 'klass8-engine',
  };
  const unit = target.kind === 'new' ? { id: target.unit_id, subject: target.subject, form: target.class_name, title: target.unit_title, short: target.unit_title, focus: target.unit_title, quiz: [] } : null;
  const t = now();
  await env.DB.prepare('INSERT INTO lesson_drafts (id, target_id, kind, subject, class_name, lang, unit, body, check_notes, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(uuid(), target.id, target.kind, target.subject, target.class_name, target.lang, unit ? JSON.stringify(unit) : null, JSON.stringify(lesson), v.problems.join('\n') || null, v.ok ? 'checked' : 'flagged', t, t)
    .run();
  await env.DB.prepare("UPDATE lesson_targets SET status = 'drafted', updated_at = ? WHERE id = ?").bind(t, target.id).run();
  return v.ok ? 'checked' : 'flagged';
}

// ---------- programmes: official objectives into the work list ----------
const Topics = z.object({
  topics: z
    .array(z.object({ title: s(160), lessons: z.array(z.object({ title: s(160), objective: s(600) })).min(1).max(12) }))
    .min(1)
    .max(40),
});
const PROGRAMME_SYSTEM = `You read an official Cameroonian secondary school programme (syllabus) and list what it requires for the class given: its topics in order, and for each topic the lessons to teach, each with the objective in the programme's own words, shortened if long. Do not add anything the programme does not ask. Reply with JSON only: {"topics": [{"title": string, "lessons": [{"title": string, "objective": string}]}]}`;

export async function programmeTargets(env, programme) {
  const out = await task(env, {
    system: PROGRAMME_SYSTEM,
    prompt: `Subject: ${subjectTitle(programme.subject)}. Class: ${levelText(programme.class_name)}. Language of the lessons: ${programme.lang === 'fr' ? 'French' : 'English'}.\n\nThe programme:\n"""\n${programme.text.slice(0, 60000)}\n"""`,
    schema: Topics,
    maxTokens: 8000,
    reasoning: 'medium',
  });
  const t = now();
  const stmts = [];
  out.topics.forEach((topic, ti) => {
    const unitId = `x-${programme.subject}-${slug(programme.class_name)}-${slug(topic.title)}`.slice(0, 60);
    topic.lessons.forEach((l, li) => {
      stmts.push(
        env.DB.prepare("INSERT INTO lesson_targets (id, kind, subject, class_name, lang, unit_id, unit_title, lesson_id, title, objective, source, priority, status, created_at, updated_at) VALUES (?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'todo', ?, ?)").bind(
          uuid(),
          programme.subject,
          programme.class_name,
          programme.lang,
          unitId,
          topic.title,
          `${unitId}-${li + 1}`.slice(0, 64),
          l.title,
          l.objective,
          programme.name,
          (ti + 1) * 100 + li, // a new programme goes before the lessons to complete
          t,
          t
        )
      );
    });
  });
  if (stmts.length) await env.DB.batch(stmts);
  await env.DB.prepare('UPDATE programmes SET targets = ? WHERE id = ?').bind(stmts.length, programme.id).run();
  return stmts.length;
}

// ---------- the night tick (every 5 minutes, one lesson every 15) ----------
let busy = false;
export async function lessonTick(env, t = now(), { force = false } = {}) {
  if (busy || setting('lesson_engine') === 'off') return null;
  const d = new Date(t + TZ_MS);
  const h = d.getUTCHours();
  if (!force && !(h >= 23 || h < 5)) return null;
  if (!force && d.getUTCMinutes() % 15 >= 5) return null;
  busy = true;
  try {
    await seedTargets(env);
    const target = await env.DB.prepare("SELECT * FROM lesson_targets WHERE status = 'todo' OR (status = 'failed' AND tries < 3) ORDER BY priority LIMIT 1").first();
    if (!target) return null;
    try {
      const status = await workOnLesson(env, target);
      return { target: target.title, status };
    } catch (e) {
      await env.DB.prepare("UPDATE lesson_targets SET status = 'failed', tries = tries + 1, updated_at = ? WHERE id = ?").bind(now(), target.id).run();
      return { target: target.title, status: 'failed', error: String(e?.message || e).slice(0, 200) };
    }
  } finally {
    busy = false;
  }
}

// ---------- the official sites, once a week ----------
const strip = (html) =>
  String(html || '')
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const Summary = z.object({ points: z.array(s(300)).max(8).default([]) });

export async function researchTick(env, t = now(), { force = false } = {}) {
  const d = new Date(t + TZ_MS);
  // Sunday night, once a week
  if (!force && !(d.getUTCDay() === 0 && d.getUTCHours() === 23)) return null;
  if (!force && Number(setting('research_last') || 0) > t - 5 * 86_400_000) return null;
  await saveSettings(env, { research_last: String(t) }, 'night');
  const { results } = await env.DB.prepare('SELECT * FROM research_sources ORDER BY created_at').all();
  const changed = [];
  for (const src of results) {
    try {
      const res = await fetch(src.url, { headers: { 'user-agent': 'Klass8 education research (weekly check)' }, signal: AbortSignal.timeout(20_000), redirect: 'follow' });
      const text = strip(await res.text()).slice(0, 40000);
      const hash = createHash('sha256').update(text).digest('hex');
      if (src.last_hash && src.last_hash !== hash) {
        let points = [];
        try {
          points = (
            await task(env, {
              system: 'You read an official Cameroonian education page and list, in plain words, what it says that matters to secondary school students, teachers or parents: syllabus changes, examination dates and rules, new subjects or classes, announcements. Reply with JSON only: {"points": [string]}.',
              prompt: `Page: ${src.label || src.url}\n"""\n${text.slice(0, 20000)}\n"""`,
              schema: Summary,
              maxTokens: 1500,
              reasoning: 'low',
              hedge: false,
            })
          ).points;
        } catch {
          // the change is still reported, without a summary
        }
        await env.DB.prepare('UPDATE research_sources SET last_hash = ?, last_checked = ?, last_changed = ?, summary = ?, error = NULL WHERE id = ?').bind(hash, t, t, points.join('\n') || 'The page changed.', src.id).run();
        changed.push({ label: src.label || src.url, points });
      } else {
        await env.DB.prepare('UPDATE research_sources SET last_hash = ?, last_checked = ?, error = NULL WHERE id = ?').bind(hash, t, src.id).run();
      }
    } catch (e) {
      await env.DB.prepare('UPDATE research_sources SET last_checked = ?, error = ? WHERE id = ?').bind(t, String(e?.message || e).slice(0, 200), src.id).run();
    }
  }
  if (changed.length) {
    const { results: owners } = await env.DB.prepare("SELECT id FROM admins WHERE disabled = 0 AND role IN ('ceo', 'cto')").all();
    for (const o of owners) {
      await adminNotice(env, o.id, 'research', `${changed.length} official page${changed.length > 1 ? 's' : ''} changed`, changed.map((c) => `${c.label}: ${c.points.slice(0, 3).join(' ') || 'changed'}`).join('\n').slice(0, 580));
    }
  }
  return changed.length;
}
