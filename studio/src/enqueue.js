// Adds a job to the queue:  node src/enqueue.js <topic> <en|fr> [now]
import { randomBytes } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { TOPICS } from '../topics/index.js';

const [topic, lang, now] = process.argv.slice(2);
if (!TOPICS[topic] || !['en', 'fr'].includes(lang)) {
  console.error(`usage: enqueue.js <${Object.keys(TOPICS).join('|')}> <en|fr> [now]`);
  process.exit(2);
}
const QUEUE = process.env.STUDIO_QUEUE || '/queue';
mkdirSync(QUEUE, { recursive: true });
const id = `${new Date().toISOString().slice(0, 10)}-${topic}-${lang}-${randomBytes(3).toString('hex')}`;
const job = { id, kind: TOPICS[topic].kind, topic, lang, formats: ['tiktok', 'youtube'], status: 'waiting', runNow: now === 'now', requestedBy: 'operator', createdAt: Date.now() };
writeFileSync(join(QUEUE, `${id}.json`), JSON.stringify(job, null, 2));
console.log(id);
