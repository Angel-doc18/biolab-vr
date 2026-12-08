// Narration with Piper (free, offline, MIT). Voices whose licences allow
// commercial videos:
//   English: en_GB-cori-high     (LibriVox recordings, public domain)
//   French:  fr_FR-siwis-medium  (SIWIS database, CC BY 4.0: credited in docs/STUDIO.md)
// (en_US-lessac is NOT used: its recordings are licensed for research only.)
// Each sentence is cached by its text and voice, so nothing is spoken twice.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { duration, run } from './ff.js';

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

// The clearer voice: the app's own Kokoro server (natural, Apache 2.0; British
// male in English, SIWIS in French), reached on the Studio's internal network.
// Piper stays as the fallback. Either way the voice goes through a clarity
// chain: low cut, a little less boom, more presence, a soft de-esser and
// gentle compression, so every word reads over the music.
const KOKORO_URL = process.env.STUDIO_VOICE_URL || '';
const KOKORO_KEY = process.env.STUDIO_VOICE_KEY || '';
const KOKORO_SPEED = { tutorial: 0.95, commercial: 1.0 };
const CLARITY = 'highpass=f=75,equalizer=f=230:t=q:w=1.0:g=-2.5,equalizer=f=3300:t=q:w=1.2:g=3.5,equalizer=f=9000:t=q:w=1.5:g=1.5,deesser=i=0.35,acompressor=threshold=-21dB:ratio=3:attack=4:release=90:makeup=2.5,aresample=44100';
export const engine = () => (KOKORO_URL && KOKORO_KEY ? 'kokoro' : 'piper');

async function kokoro(text, lang, kind) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 150_000);
  try {
    const r = await fetch(`${KOKORO_URL.replace(/\/+$/, '')}/tts`, {
      method: 'POST',
      signal: ctrl.signal,
      // low priority: people using the app are served first
      headers: { 'x-voice-key': KOKORO_KEY, 'x-voice-priority': 'low', 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang, speed: KOKORO_SPEED[kind] || 1 }),
    });
    if (!r.ok) throw new Error(`voice server ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

async function piper(said, lang, kind, out) {
  const voice = VOICES[lang] || VOICES.en;
  await new Promise((resolve, reject) => {
    // run from Piper's folder: it finds its pronunciation data (espeak-ng-data) there
    const p = spawn(PIPER, ['-m', join(VOICE_DIR, `${voice}.onnx`), '--json-input', '--length_scale', String(PACE[kind] || 1), '--sentence_silence', '0.3'], { stdio: ['pipe', 'ignore', 'pipe'], cwd: dirname(PIPER) });
    let err = '';
    p.stderr.on('data', (d) => (err = (err + d).slice(-2000)));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 && existsSync(out) ? resolve() : reject(new Error(`Piper failed (${code}): ${err.split('\n').filter(Boolean).slice(-2).join(' | ')}`))));
    p.stdin.end(`${asciiJson({ text: said, output_file: out })}\n`);
  });
}

export async function speak(text, lang, { kind = 'tutorial', dir = join(CACHE, 'speech') } = {}) {
  const said = speakable(text, lang);
  mkdirSync(dir, { recursive: true });
  const how = engine();
  const key = createHash('sha1').update(`${how}|${VOICES[lang]}|${kind}|${said}`).digest('hex').slice(0, 16);
  const file = join(dir, `${key}.wav`);
  if (!existsSync(file)) {
    const raw = join(dir, `${key}.raw`);
    let made = false;
    if (how === 'kokoro') {
      try {
        writeFileSync(raw, await kokoro(said, lang, kind));
        made = true;
      } catch (e) {
        console.error(`kokoro voice unavailable (${e.message}); using Piper`);
      }
    }
    if (!made) await piper(said, lang, kind, raw);
    await run(['-i', raw, '-af', CLARITY, '-ac', '1', file]);
    rmSync(raw, { force: true });
  }
  return { file, duration: await duration(file), text: String(text).trim() };
}

// The app's own tutor voice, as the live API serves it (the school's Kokoro
// server at its usual speed), for the walkthrough: the demo app's voice
// requests are answered with these clips while it is filmed, so the tutor in
// the video speaks exactly as it does for students. Without the voice server,
// Piper stands in. Returns { file, bytes, type }.
export async function appVoiceClip(text, lang, dir) {
  mkdirSync(dir, { recursive: true });
  const key = createHash('sha1').update(`app|${engine()}|${lang}|${text}`).digest('hex').slice(0, 16);
  if (engine() === 'kokoro') {
    const file = join(dir, `${key}.mp3`);
    if (!existsSync(file)) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 150_000);
      try {
        const r = await fetch(`${KOKORO_URL.replace(/\/+$/, '')}/tts`, {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'x-voice-key': KOKORO_KEY, 'x-voice-priority': 'low', 'content-type': 'application/json' },
          body: JSON.stringify({ text, lang }),
        });
        if (!r.ok) throw new Error(`voice server ${r.status}`);
        writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      } finally {
        clearTimeout(timer);
      }
    }
    return { file, bytes: readFileSync(file), type: 'audio/mpeg' };
  }
  const file = join(dir, `${key}.wav`);
  if (!existsSync(file)) await piper(speakable(text, lang), lang, 'tutorial', file);
  return { file, bytes: readFileSync(file), type: 'audio/wav' };
}
