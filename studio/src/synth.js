// Music and sound effects made here (no stock audio, no licences, the same
// every time): a calm bed of soft pads and sparse bells for tutorials, a more
// rhythmic one for commercials, a soft tap and a whoosh. Written as 16-bit
// stereo WAV at 44.1 kHz.
import { writeFileSync } from 'node:fs';

const RATE = 44100;

function wav(file, left, right = left) {
  const n = left.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
  }
  writeFileSync(file, buf);
  return file;
}

// a small fixed random generator (the same music every time)
function rand(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const smoother = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));

// I - vi - IV - V in D major, as gentle 7th chords (MIDI notes)
const CHORDS = [
  [50, 57, 62, 66, 69], // D maj7-ish
  [47, 54, 59, 62, 66], // Bm7
  [43, 50, 55, 59, 62], // G maj
  [45, 52, 57, 61, 64], // A
];

// Music bed: kind 'tutorial' (pads + bells, 70 bpm feel) or 'commercial'
// (pads + soft kick and hats, 104 bpm). seconds: the video's length.
export function music(file, seconds, kind = 'tutorial') {
  const n = Math.ceil((seconds + 1) * RATE);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const r = rand(kind === 'commercial' ? 11 : 5);
  const bpm = kind === 'commercial' ? 104 : 70;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const chordLen = kind === 'commercial' ? bar : bar * 2;
  // pads: each chord fades in and out over the next, slight detune for width
  for (let c = 0; c * chordLen < seconds + 1; c++) {
    const notes = CHORDS[c % CHORDS.length];
    const t0 = c * chordLen;
    const len = chordLen * 1.35;
    const s0 = Math.floor(t0 * RATE);
    const s1 = Math.min(n, Math.floor((t0 + len) * RATE));
    for (const [k, m] of notes.entries()) {
      const f = hz(m + (kind === 'commercial' ? 0 : 0));
      const det = 1 + (k % 2 ? 0.0028 : -0.0021);
      const vol = (kind === 'commercial' ? 0.045 : 0.055) / notes.length * (k === 0 ? 1.6 : 1);
      const pan = 0.5 + (k - 2) * 0.12;
      for (let i = s0; i < s1; i++) {
        const t = (i - s0) / RATE;
        const env = smoother(t / (len * 0.35)) * smoother((len - t) / (len * 0.4));
        const ph = 2 * Math.PI * f * (i / RATE);
        // soft tone: a sine with a little second harmonic
        const v = vol * env * (Math.sin(ph) + 0.18 * Math.sin(2 * ph * det) + 0.08 * Math.sin(3 * ph));
        L[i] += v * (1 - pan) * 1.4;
        R[i] += v * pan * 1.4;
      }
    }
  }
  // bells: sparse, from the chord's notes an octave up, long decay
  const bellEvery = kind === 'commercial' ? beat * 2 : bar;
  for (let t = bar; t < seconds; t += bellEvery) {
    if (r() < (kind === 'commercial' ? 0.35 : 0.55)) continue;
    const notes = CHORDS[Math.floor(t / chordLen) % CHORDS.length];
    const f = hz(notes[1 + Math.floor(r() * 3)] + 24);
    const s0 = Math.floor(t * RATE);
    const pan = 0.3 + r() * 0.4;
    for (let i = s0; i < Math.min(n, s0 + RATE * 3); i++) {
      const tt = (i - s0) / RATE;
      const env = Math.exp(-tt * 2.2) * smoother(tt / 0.004);
      const v = 0.035 * env * (Math.sin(2 * Math.PI * f * tt) + 0.3 * Math.sin(2 * Math.PI * f * 2.76 * tt) * Math.exp(-tt * 4));
      L[i] += v * (1 - pan) * 1.6;
      R[i] += v * pan * 1.6;
    }
  }
  // commercial: a soft kick on 1 and 3, closed hats on the off-beats
  if (kind === 'commercial') {
    for (let t = 0; t < seconds; t += beat) {
      const beatNo = Math.round(t / beat) % 4;
      const s0 = Math.floor(t * RATE);
      if (beatNo === 0 || beatNo === 2) {
        for (let i = s0; i < Math.min(n, s0 + RATE * 0.35); i++) {
          const tt = (i - s0) / RATE;
          const f = 50 + 70 * Math.exp(-tt * 28);
          const v = 0.16 * Math.exp(-tt * 9) * Math.sin(2 * Math.PI * f * tt);
          L[i] += v;
          R[i] += v;
        }
      }
      const h0 = Math.floor((t + beat / 2) * RATE);
      for (let i = h0; i < Math.min(n, h0 + RATE * 0.05); i++) {
        const tt = (i - h0) / RATE;
        const v = 0.022 * Math.exp(-tt * 70) * (r() * 2 - 1);
        L[i] += v * 0.8;
        R[i] += v;
      }
    }
  }
  // fade in and out
  const fade = Math.floor(RATE * 1.5);
  for (let i = 0; i < n; i++) {
    const g = smoother(i / fade) * smoother((n - i) / (fade * 1.6));
    L[i] *= g;
    R[i] *= g;
  }
  return wav(file, L, R);
}

// A soft tap: a tiny click and a short wooden tone.
export function tap(file) {
  const n = Math.floor(RATE * 0.09);
  const out = new Float32Array(n);
  const r = rand(3);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    out[i] = 0.25 * Math.exp(-t * 60) * Math.sin(2 * Math.PI * 1300 * t) + 0.08 * Math.exp(-t * 400) * (r() * 2 - 1);
  }
  return wav(file, out);
}

// A whoosh: noise swept by a moving band, rising then falling.
export function whoosh(file, seconds = 0.5) {
  const n = Math.floor(RATE * seconds);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const r = rand(9);
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    const env = Math.sin(Math.PI * x) ** 2;
    const cut = 0.02 + 0.25 * Math.sin(Math.PI * x); // filter opens and closes
    lpL += cut * ((r() * 2 - 1) - lpL);
    lpR += cut * ((r() * 2 - 1) - lpR);
    L[i] = 0.5 * env * lpL * (1 - x * 0.6);
    R[i] = 0.5 * env * lpR * (0.4 + x * 0.6);
  }
  return wav(file, L, R);
}

// A soft pop (a chip appearing): a quick falling sine with a tiny click.
export function pop(file) {
  const n = Math.floor(RATE * 0.16);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = 900 * Math.exp(-t * 18) + 380;
    ph += (2 * Math.PI * f) / RATE;
    out[i] = 0.32 * Math.exp(-t * 32) * Math.sin(ph) * smoother(t / 0.002);
  }
  return wav(file, out);
}

// A chime (the logo, the call to action): two bell partials and a soft fifth.
export function chime(file) {
  const n = Math.floor(RATE * 1.8);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const notes = [[hz(86), 0.16, 0.45], [hz(93), 0.1, 0.55], [hz(98), 0.07, 0.5]];
  for (const [i0, [f, v, pan]] of notes.entries()) {
    const s0 = Math.floor(i0 * 0.06 * RATE);
    for (let i = s0; i < n; i++) {
      const t = (i - s0) / RATE;
      const env = Math.exp(-t * 2.6) * smoother(t / 0.003);
      const x = v * env * (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 5));
      L[i] += x * (1 - pan) * 1.4;
      R[i] += x * pan * 1.4;
    }
  }
  return wav(file, L, R);
}
