// The demo school looks alive: enough people, progress for every student
// (no zeros), class work done, parents linked, full access, practice papers.
// Needs the app data file (studio/demo/build, made by server/setup.sh or
// demo/appdata.cjs); skipped without it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const build = new URL('../demo/build/', import.meta.url);
const appdata = join(build.pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'appdata.json');
const practice = join(build.pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'practice-papers.json');

test('the seed makes a rich demo school', { skip: !existsSync(appdata) && 'no app data file' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'k8seed-'));
  const args = [new URL('../demo/seed.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), dir, appdata];
  if (existsSync(practice)) args.push(practice);
  const out = execFileSync(process.execPath, args, { env: { PATH: process.env.PATH, DEMO_MODE: '1', NODE_NO_WARNINGS: '1' } }).toString();
  const summary = JSON.parse(out.trim().split('\n').pop());
  assert.equal(summary.ok, true, summary.problems.join('; '));
  const db = new DatabaseSync(join(dir, 'klass8.db'));
  const n = (q) => db.prepare(q).get().n;
  assert.ok(n("SELECT COUNT(*) AS n FROM users WHERE role = 'student'") >= 24);
  assert.equal(n("SELECT COUNT(*) AS n FROM users WHERE role = 'student' AND id NOT IN (SELECT user_id FROM progress)"), 0, 'every student has progress');
  assert.equal(n('SELECT COUNT(*) AS n FROM progress WHERE mastery = 0 OR xp = 0 OR streak = 0 OR minutes_week = 0 OR mocks_done = 0'), 0, 'no zeros on the screens');
  assert.ok(n('SELECT COUNT(*) AS n FROM assignment_done') >= 100);
  assert.equal(n('SELECT COUNT(*) AS n FROM parent_links'), 5); // 2 parents x 2 children, and the teacher's son
  assert.ok(n("SELECT COUNT(*) AS n FROM users WHERE role = 'partner'") === 2, 'a partner and a special partner');
  assert.ok(n('SELECT COUNT(*) AS n FROM commissions') > 10, 'invite and earn has earnings');
  assert.equal(n("SELECT COUNT(*) AS n FROM users WHERE pro_until IS NULL OR pro_until < strftime('%s','now') * 1000"), 0, 'everyone has full access');
  assert.ok(n("SELECT COUNT(*) AS n FROM users WHERE email NOT LIKE '%.test'") === 0, 'only .test addresses');
  if (existsSync(practice)) assert.ok(n("SELECT COUNT(*) AS n FROM past_papers WHERE kind = 'practice'") > 100);
  db.close();
});
