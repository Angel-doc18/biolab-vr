// Has the real AI answer the requests the Studio's demo could not (logged in
// its ai-misses.jsonl), exactly as the app's routes would, and writes the
// answers with their cache keys for the demo seed. Runs inside the live API
// container (the AI keys are there); it only reads requests and writes a file.
//   node /tmp/ai-fill.mjs /tmp/ai-misses.jsonl /tmp/ai-fixtures.json
import { readFileSync, writeFileSync } from 'node:fs';
import { D1 } from '/app/server/d1.js';
import { checkSolution, explainItems, solveQuestion } from '/app/src/lib/ai.js';
import { loadSettings } from '/app/src/lib/settings.js';

const [missFile, outFile] = process.argv.slice(2);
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
writeFileSync(outFile, JSON.stringify(out));
console.log(`${out.length} answers written`);
