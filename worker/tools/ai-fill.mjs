// Has the real AI answer the requests the Studio's demo could not (logged in
// its ai-misses.jsonl), exactly as the app's routes would, and writes the
// answers with their cache keys for the demo seed. Runs inside the live API
// container (the AI keys are there); it only reads requests and writes a file.
//   node /tmp/ai-fill.mjs /tmp/ai-misses.jsonl /tmp/ai-fixtures.json [/tmp/ai-replies.json]
// Requests to the AI itself (route 'chat': marking, the tutor chat, ...) are
// answered as they were asked and kept by their key in ai-replies.json, merged
// with the replies already there.
import { readFileSync, writeFileSync } from 'node:fs';
import { D1 } from '/app/server/d1.js';
import { existsSync } from 'node:fs';
import { checkSolution, explainItems, solveQuestion } from '/app/src/lib/ai.js';
import { aiChat } from '/app/src/lib/llm.js';
import { loadSettings } from '/app/src/lib/settings.js';

const [missFile, outFile, repliesFile] = process.argv.slice(2);
const replies = repliesFile && existsSync(repliesFile) ? JSON.parse(readFileSync(repliesFile, 'utf8')) : {};
const env = { ...process.env, DB: new D1(`${process.env.DATA_DIR || '/data'}/klass8.db`) };
await loadSettings(env, true);
const seen = new Map();
for (const line of readFileSync(missFile, 'utf8').split('\n').filter(Boolean)) {
  const m = JSON.parse(line);
  if (!seen.has(m.key)) seen.set(m.key, m);
}
const out = [];
for (const m of seen.values()) {
  const p = m.params;
  try {
    if (m.route === 'chat') {
      if (!(m.key in replies)) replies[m.key] = (await aiChat(env, { ...p, hedge: false })).text;
      continue;
    }
    if (m.route === 'solve') {
      let solution = await solveQuestion(env, p);
      const verdict = await checkSolution(env, { subject: p.subject, className: p.className, question: p.question, solution });
      if (!verdict.correct && verdict.problems) solution = await solveQuestion(env, { ...p, note: verdict.problems }).catch(() => solution);
      out.push({ key: m.key, kind: 'solve', body: solution });
    } else if (m.route === 'explain') {
      out.push({ key: m.key, kind: p.kind, body: await explainItems(env, p) });
    }
    console.log(`ok ${m.route} ${String(p.question || p.title).slice(0, 60)}`);
  } catch (e) {
    console.log(`FAIL ${m.route} ${String(p.question || p.title).slice(0, 60)}: ${e.message}`);
  }
}
// kept with the answers made before (other films), the newest winning
const before = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : [];
const merged = [...before.filter((x) => !out.some((y) => y.key === x.key)), ...out];
writeFileSync(outFile, JSON.stringify(merged));
console.log(`${out.length} answers made, ${merged.length} kept`);
if (repliesFile) {
  writeFileSync(repliesFile, JSON.stringify(replies));
  console.log(`${Object.keys(replies).length} AI replies kept`);
}
