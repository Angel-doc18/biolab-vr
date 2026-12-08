// Recording the explanations ahead (night work). The tutor's voice on the
// school's own Kokoro server keeps every clip it makes, and a kept clip plays
// at once and costs nothing. So at night, while the server is free, the
// spoken parts of the solutions the night engine kept are made into clips,
// cut exactly as the phone cuts them (the app's own speech rules, copied to
// assets/pronounce.mjs at deploy): when a student presses play, the voice
// starts at once. No AI tokens: only the server's own time, a few clips at a
// time, and never while the Video Studio needs it more.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { now } from './http.js';
import { setting, saveSettings } from './settings.js';
import { kokoroVoice, voiceEngine } from '../routes/voice.js';

const FILE = fileURLToPath(new URL('../../assets/pronounce.mjs', import.meta.url));
const TZ_MS = 3600_000;
const PER_TICK = 12; // clips every 5 minutes
let speech = null;
const rules = async () => (speech ??= existsSync(FILE) ? await import(FILE) : null);

const looksFrench = (t) => (String(t).match(/\b(le|la|les|des|est|une|pour|avec|dans|sur)\b/gi) || []).length > 3;

// The texts the phone speaks for a kept solution: each step's words.
const spoken = (body) => (Array.isArray(body?.steps) ? body.steps.map((s) => s.say || s.board).filter(Boolean) : []);

let busy = false;
export async function audioTick(env, t = now(), { force = false } = {}) {
  if (busy || setting('audio_warm') === 'off' || voiceEngine(env) !== 'kokoro') return null;
  const h = new Date(t + TZ_MS).getUTCHours();
  if (!force && !(h >= 23 || h < 5)) return null;
  const r = await rules();
  if (!r?.forSpeech || !r?.speechChunks) return null;
  busy = true;
  let made = 0;
  try {
    const after = Number(setting('audio_warm_after') || 0);
    const { results } = await env.DB.prepare("SELECT key, body, created_at FROM ai_explanations WHERE kind = 'solve' AND created_at > ? ORDER BY created_at LIMIT 20").bind(after).all();
    let last = after;
    for (const row of results) {
      let body = null;
      try {
        body = JSON.parse(row.body);
      } catch {
        // skip a damaged row
      }
      const texts = spoken(body);
      if (texts.length && !looksFrench(texts.join(' '))) {
        // the first step also as the phone starts it (short pieces first)
        const pieces = new Set(texts.flatMap((x, i) => [...r.speechChunks(r.forSpeech(x, 'en')), ...(i === 0 ? r.speechChunks(r.forSpeech(x, 'en'), 360, 100, true) : [])]));
        for (const p of pieces) {
          if (made >= PER_TICK * 2) break;
          try {
            const out = await kokoroVoice(env, p.replace(/\s+/g, ' '), 'en', true);
            if (out.fresh) made += 1;
          } catch {
            return { made, stopped: true }; // the voice server is busy or at its limit: next tick
          }
        }
        if (made >= PER_TICK * 2) break;
      }
      last = row.created_at;
      if (made >= PER_TICK) break;
    }
    if (last > after) await saveSettings(env, { audio_warm_after: String(last) }, 'night');
    return { made };
  } finally {
    busy = false;
  }
}
