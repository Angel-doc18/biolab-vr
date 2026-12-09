// The sound: narration placed on the video's clock, music made here and
// ducked under the voice (about 12 dB), a whoosh on every cut, a pop on each
// chip, a chime on the logo and the call to action; loudness -14 LUFS
// integrated, true peak under -1.5 dBTP (two-pass loudnorm), AAC 192k.
import { join } from 'node:path';
import { run, runVerbose } from './ff.js';
import { chime, music, pop, whoosh } from './synth.js';

export async function mix({ dir, total, voice, sfx = [], kind = 'commercial', out }) {
  const files = {
    music: music(join(dir, 'music.wav'), total, kind),
    whoosh: whoosh(join(dir, 'whoosh.wav'), 0.55),
    pop: pop(join(dir, 'pop.wav')),
    chime: chime(join(dir, 'chime.wav')),
  };
  const vol = { whoosh: 0.55, pop: 0.42, chime: 0.5 };
  const inputs = ['-i', files.music];
  const parts = [];
  const vlab = [];
  voice.forEach((v, i) => {
    inputs.push('-i', v.file);
    const ms = Math.max(0, Math.round(v.at * 1000));
    parts.push(`[${i + 1}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${ms}|${ms}[v${i}]`);
    vlab.push(`[v${i}]`);
  });
  let n = voice.length + 1;
  const flab = [];
  for (const e of sfx) {
    if (!files[e.kind]) continue;
    inputs.push('-i', files[e.kind]);
    const ms = Math.max(0, Math.round(e.at * 1000));
    parts.push(`[${n}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${ms}|${ms},volume=${vol[e.kind]}[f${n}]`);
    flab.push(`[f${n}]`);
    n += 1;
  }
  const T = total.toFixed(3);
  parts.push(`${vlab.join('')}amix=inputs=${vlab.length}:normalize=0,apad=whole_dur=${T}[voice]`);
  parts.push('[voice]asplit=2[vk][vm]');
  // the music sits lower and ducks deeper under the voice (about 15 dB), so speech stays clear
  parts.push(`[0:a]aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${kind === 'commercial' ? 1.3 : 1.05},apad=whole_dur=${T}[bed]`);
  parts.push('[bed][vk]sidechaincompress=threshold=0.008:ratio=14:attack=20:release=500:makeup=1[duck]');
  if (flab.length) parts.push(`${flab.join('')}amix=inputs=${flab.length}:normalize=0,apad=whole_dur=${T}[fx]`);
  parts.push(`[vm][duck]${flab.length ? '[fx]' : ''}amix=inputs=${flab.length ? 3 : 2}:normalize=0:duration=longest,atrim=0:${T}[mix]`);
  const raw = join(dir, 'mix-raw.wav');
  await run([...inputs, '-filter_complex', parts.join(';'), '-map', '[mix]', '-ar', '48000', raw]);
  const { err } = await runVerbose(['-i', raw, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-']);
  const m = JSON.parse(err.slice(err.lastIndexOf('{'), err.lastIndexOf('}') + 1));
  await run(['-i', raw, '-af', `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`, '-c:a', 'aac', '-b:a', '192k', out]);
  return { file: out, measured: m };
}

// Measures a finished file's loudness (for the report).
export async function loudness(file) {
  const { err } = await runVerbose(['-i', file, '-vn', '-af', 'loudnorm=I=-14:TP=-1.5:print_format=json', '-f', 'null', '-']);
  const m = JSON.parse(err.slice(err.lastIndexOf('{'), err.lastIndexOf('}') + 1));
  return { lufs: Number(m.input_i), truePeak: Number(m.input_tp) };
}

// One track from many clips, each at its time (seconds): a walkthrough step's
// tutor voice, so the final mix takes one input per step.
export async function track(out, events) {
  const inputs = [];
  const parts = [];
  events.forEach((e, i) => {
    inputs.push('-i', e.file);
    const ms = Math.max(0, Math.round(e.t * 1000));
    parts.push(`[${i}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${ms}|${ms}[a${i}]`);
  });
  parts.push(`${events.map((_, i) => `[a${i}]`).join('')}amix=inputs=${events.length}:normalize=0[out]`);
  await run([...inputs, '-filter_complex', parts.join(';'), '-map', '[out]', '-ar', '44100', out]);
  return out;
}
