// Narration with Piper (free, offline, MIT). Voices whose licences allow
// commercial videos:
//   English: en_GB-cori-high     (LibriVox recordings, public domain)
//   French:  fr_FR-siwis-medium  (SIWIS database, CC BY 4.0: credited in docs/STUDIO.md)
// (en_US-lessac is NOT used: its recordings are licensed for research only.)
// Each sentence is cached by its text and voice, so nothing is spoken twice.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { duration } from './ff.js';

export const VOICES = { en: 'en_GB-cori-high', fr: 'fr_FR-siwis-medium' };
const CACHE = process.env.STUDIO_CACHE || join(process.cwd(), '.cache');
const PIPER = process.env.STUDIO_PIPER || join(CACHE, 'piper', process.platform === 'win32' ? 'piper.exe' : 'piper');
const VOICE_DIR = process.env.STUDIO_VOICES || join(CACHE, 'voices');

// A tutorial is said calmly, a commercial a little faster.
const PACE = { tutorial: 1.06, commercial: 0.96 };

// What the voice should not read as written.
export function speakable(text, lang) {
  return String(text)
    .replace(/klass8\.com\/app/gi, lang === 'fr' ? 'Klass huit point com, slash app' : 'Klass eight dot com slash app')
    .replace(/Klass8/g, lang === 'fr' ? 'Klass huit' : 'Klass eight')
    .replace(/\bGCE\b/g, 'G C E')
    .replace(/\bFCFA\b/g, lang === 'fr' ? 'francs CFA' : 'francs C F A')
    .replace(/\s+/g, ' ')
    .trim();
}

// JSON with every letter outside ASCII escaped (é is sent as é), so the
// text reaches Piper the same way on every system's console.
const asciiJson = (obj) => JSON.stringify(obj).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export async function speak(text, lang, { kind = 'tutorial', dir = join(CACHE, 'speech') } = {}) {
  const voice = VOICES[lang] || VOICES.en;
  const said = speakable(text, lang);
  mkdirSync(dir, { recursive: true });
  const key = createHash('sha1').update(`${voice}|${PACE[kind]}|${said}`).digest('hex').slice(0, 16);
  const file = join(dir, `${key}.wav`);
  if (!existsSync(file)) {
    await new Promise((resolve, reject) => {
      // run from Piper's folder: it finds its pronunciation data (espeak-ng-data) there
      const p = spawn(PIPER, ['-m', join(VOICE_DIR, `${voice}.onnx`), '--json-input', '--length_scale', String(PACE[kind] || 1), '--sentence_silence', '0.3'], { stdio: ['pipe', 'ignore', 'pipe'], cwd: dirname(PIPER) });
      let err = '';
      p.stderr.on('data', (d) => (err = (err + d).slice(-2000)));
      p.on('error', reject);
      p.on('close', (code) => (code === 0 && existsSync(file) ? resolve() : reject(new Error(`Piper failed (${code}): ${err.split('\n').filter(Boolean).slice(-2).join(' | ')}`))));
      p.stdin.end(`${asciiJson({ text: said, output_file: file })}\n`);
    });
  }
  return { file, duration: await duration(file), text: String(text).trim() };
}
