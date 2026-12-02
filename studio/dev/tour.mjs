// Development: walks paths through the demo app and prints what each screen
// says (and saves a screenshot), to write clips for new videos.
//   node dev/tour.mjs <paths.json> <outDir>      (inside the Studio container)
// paths.json: [{ name, account, lang, taps: [target | { scroll: px } | { back: true } | { type, target } | { wait: ms }] }]
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, openApp, runOp } from '../src/record.js';
import { demoAccounts } from '../src/accounts.js';
import { untilSettled } from '../src/clips.js';

const [file, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const baseUrl = process.env.TOUR_BASE || 'http://demo:8081';
const hosts = (process.env.TOUR_HOSTS || 'demo:8081,demo:8787').split(',');
const accounts = demoAccounts();
for (const p of JSON.parse(readFileSync(file, 'utf8'))) {
  const lang = p.lang || 'en';
  const s = await openApp({ baseUrl, hosts, lang });
  try {
    if (p.account) await runOp(s, { op: 'login', account: p.account }, { lang, fast: true, accounts, baseUrl, shotDir: out });
    await untilSettled(s.page);
    let i = 0;
    for (const t of [null, ...(p.taps || [])]) {
      if (t?.scroll) await runOp(s, { op: 'scroll', by: t.scroll }, { lang, fast: true, accounts, baseUrl });
      else if (t?.back) await s.page.goBack().catch(() => {});
      else if (t?.type) await runOp(s, { op: 'type', target: t.target, value: t.type }, { lang, fast: true, accounts, baseUrl });
      else if (t?.wait) await new Promise((r) => setTimeout(r, t.wait));
      else if (t) await runOp(s, { op: 'tap', target: t }, { lang, fast: true, accounts, baseUrl, shotDir: out });
      await untilSettled(s.page, { timeout: 8000 });
      const text = (await s.page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').trim();
      const shot = join(out, `${p.name}-${i}.jpg`);
      await s.page.screenshot({ path: shot, type: 'jpeg', quality: 70 });
      console.log(`## ${p.name} ${i} ${t ? JSON.stringify(t) : '(start)'}\n${text.slice(-700)}\n`);
      i++;
    }
  } catch (e) {
    console.log(`## ${p.name} FAILED: ${String(e.message).slice(0, 400)}\n`);
  } finally {
    await closeApp(s);
  }
}
