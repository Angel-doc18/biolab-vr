// Prepares the downloaded Piper voices for the Piper program (2023.11.14-2):
// newer voice settings list a few two-letter English sounds (aɪ, aʊ, ...)
// that this program cannot read and French never uses; they are removed from
// the settings copy (the voice itself is unchanged).
//   node src/setup-voices.js <voices dir>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || join(process.cwd(), '.cache', 'voices');
for (const f of readdirSync(dir).filter((x) => x.endsWith('.onnx.json'))) {
  const path = join(dir, f);
  const j = JSON.parse(readFileSync(path, 'utf8'));
  const multi = Object.keys(j.phoneme_id_map || {}).filter((k) => [...k].length > 1);
  if (!multi.length) continue;
  for (const k of multi) delete j.phoneme_id_map[k];
  writeFileSync(path, JSON.stringify(j));
  console.log(`${f}: removed ${multi.length} sounds this Piper cannot read (${multi.join(' ')})`);
}
