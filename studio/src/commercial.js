// The commercial, start to finish, for one language:
// clips (demo app) -> voice-over (Piper) -> plan (timing from the voice) ->
// stage render per format -> one sound mix -> mux -> thumbnails, captions
// (.srt), study notes, contact sheets.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { recordClips } from './clips.js';
import { srt } from './captions.js';
import { duration, run } from './ff.js';
import { loudness, mix, track } from './mix.js';
import { buildPlan, buildTutorialPlan, buildWalkthroughPlan, thumbPlan } from './plan.js';
import { renderStills, renderVideo, stageFile } from './render.js';
import { speak } from './voice.js';

const tr = (v, lang) => (v && typeof v === 'object' && !Array.isArray(v) ? v[lang] : v);

export async function voiceFor(topic, lang, dir) {
  const say = async (text) => ({ ...(await speak(text, lang, { kind: topic.kind === 'commercial' ? 'commercial' : 'tutorial', dir })), text });
  if (topic.kind === 'tutorial' || topic.kind === 'walkthrough') {
    return {
      intro: await say(tr(topic.intro.say, lang)),
      steps: await Promise.all(topic.steps.map((s) => say(tr(s.say, lang)))),
      cta: await say(tr(topic.cta.say, lang)),
    };
  }
  return {
    hook: await Promise.all(topic.hook.map((l) => say(tr(l.text, lang)))),
    reveal: await say(tr(topic.reveal.say, lang)),
    features: await Promise.all(topic.features.map((f) => say(tr(f.say, lang)))),
    roles: await say(tr(topic.roles.say, lang)),
    cta: await say(tr(topic.cta.say, lang)),
  };
}

export function loadClips(dir, ids) {
  const out = {};
  for (const id of ids) {
    const f = join(dir, id, 'clip.json');
    if (!existsSync(f)) throw Object.assign(new Error(`Clip ${id} is missing in ${dir}.`), { studio: true });
    out[id] = { ...JSON.parse(readFileSync(f, 'utf8')), dir: join(dir, id) };
  }
  return out;
}

export async function contactSheet(video, out, { every = 6, width = 360 } = {}) {
  const d = await duration(video);
  const n = Math.max(1, Math.floor(d / every));
  const cols = Math.min(6, n);
  const rows = Math.ceil(n / cols);
  await run(['-i', video, '-vf', `fps=1/${every},scale=${width}:-1,tile=${cols}x${rows}:padding=8:color=0x0b1530`, '-frames:v', '1', '-q:v', '3', out]);
  return out;
}

function notes({ topic, lang, plan, voice, total }) {
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const lines = [`# ${tr(topic.title, lang)}`, '', tr(topic.summary, lang), '', `Length: ${mmss(total)} (${total.toFixed(1)} s). Footage: the Klass8 app in the demo school (no real accounts).`, '', '## Scenes', ''];
  for (const s of plan.scenes) {
    const what = s.type === 'feature' ? (s.problem ? `${s.headline} (problem: ${s.problem}; proof: the ${s.clip} screen; points: ${s.chips.map((c) => c.text).join(', ')})` : `${s.tagText}: ${s.headline}`) : s.type === 'hook' ? s.lines.map((l) => l.text).join(' ') : s.type === 'roles' ? s.headline : s.type === 'cta' ? `${s.headline}, ${s.url}` : 'Logo and tagline';
    lines.push(`- ${mmss(s.start)} ${s.type}: ${what}`);
  }
  lines.push('', '## Voice-over', '');
  const said = topic.kind === 'tutorial' || topic.kind === 'walkthrough' ? [voice.intro, ...voice.steps, voice.cta] : [...voice.hook, voice.reveal, ...voice.features, voice.roles, voice.cta];
  for (const v of said) lines.push(`- ${v.text}`);
  lines.push('', '## To post', '', `Title: ${tr(topic.title, lang)}`, '', `Description: ${tr(topic.summary, lang)} ${lang === 'fr' ? 'Ouvrez' : 'Open'} https://klass8.com/app`, '', lang === 'fr' ? 'Mots-clés : #Klass8 #Cameroun #lycée #collège #révisions #GCE' : 'Tags: #Klass8 #Cameroon #secondaryschool #revision #GCE', '');
  lines.push(lang === 'fr' ? 'Voix : Piper, voix fr_FR siwis (CC BY 4.0). Musique et sons : faits par Klass8.' : 'Voice: Piper, en_GB cori voice. Music and sounds: made by Klass8.', '');
  return lines.join('\n');
}

// opts: { topic, lang, work, out, formats, record: {baseUrl, hosts, accounts} | null, clipsDir, onStage(name, progress) }
export async function makeVideo({ topic, lang, work, out, formats = ['tiktok', 'youtube'], record, clipsDir, onStage = () => {} }) {
  if (topic.formats) formats = topic.formats;
  mkdirSync(work, { recursive: true });
  mkdirSync(out, { recursive: true });
  const ids = Object.keys(topic.clips);
  let dir = clipsDir;
  if (!dir) {
    dir = join(work, `clips-${lang}`);
    onStage('recording', 0);
    await recordClips(topic, { lang, ...record, outDir: dir, shotDir: work, onClip: (id, n, of) => onStage('recording', n / of) });
  }
  if (topic.kind === 'walkthrough') {
    // the steps whose clip was filmed (a skipped step is left out, and said so in skipped.json)
    const have = ids.filter((id) => existsSync(join(dir, id, 'clip.json')));
    topic = { ...topic, steps: topic.steps.filter((st) => have.includes(st.clip)) };
    if (!topic.steps.length) throw Object.assign(new Error('No step of the walkthrough could be filmed.'), { studio: true });
  }
  const clips = loadClips(dir, topic.kind === 'walkthrough' ? [...new Set(topic.steps.map((st) => st.clip))] : ids);
  onStage('voice', 0);
  const voice = await voiceFor(topic, lang, join(work, 'voice'));
  const result = { lang, files: {}, report: {} };
  let audio = null;
  let built = null;
  for (const [fi, fmt] of formats.entries()) {
    built = (topic.kind === 'walkthrough' ? buildWalkthroughPlan : topic.kind === 'tutorial' ? buildTutorialPlan : buildPlan)({ topic, lang, fmt, voice, clips });
    const page = stageFile(built.plan, clips, join(work, `stage-${lang}-${fmt}.html`));
    const silent = join(work, `${lang}-${fmt}-silent.mp4`);
    onStage(`render ${fmt}`, 0);
    const spf = await renderVideo(page, built.plan, silent, { onProgress: (p, s) => onStage(`render ${fmt}`, p, s) });
    result.report[`secondsPerFrame_${fmt}`] = Number(spf.toFixed(3));
    if (!audio) {
      onStage('sound', 0);
      // a walkthrough: each step's tutor voice as one track, on the narration's clock
      const tutorTracks = [];
      for (const [k, tt] of (built.tutor || []).entries()) {
        const f = await track(join(work, `tutor-${lang}-${k}.wav`), tt.events);
        tutorTracks.push({ file: f, at: tt.at, duration: await duration(f), text: '' });
      }
      audio = await mix({ dir: work, total: built.total, voice: [...built.voiceAt, ...tutorTracks], sfx: built.sfx, kind: topic.kind === 'commercial' ? 'commercial' : 'tutorial', out: join(work, `${lang}-audio.m4a`) });
    }
    const final = join(out, `klass8-${topic.id}-${lang}-${fmt}.mp4`);
    await run(['-i', silent, '-i', audio.file, '-map', '0:v', '-map', '1:a', '-c', 'copy', '-shortest', '-movflags', '+faststart', final]);
    result.files[fmt] = final;
    // the thumbnail: a strong frame, the logo, the headline
    const tp = thumbPlan({ topic, lang, fmt, clips });
    const tpage = stageFile(tp, clips, join(work, `thumb-${lang}-${fmt}.html`));
    const raw = join(work, `thumb-${lang}-${fmt}.jpg`);
    await renderStills(tpage, tp, [{ t: 0, out: raw }]);
    const thumb = join(out, `klass8-${topic.id}-${lang}-${fmt}-thumbnail.jpg`);
    if (fmt === 'youtube') await run(['-i', raw, '-vf', 'scale=1280:720:flags=lanczos', '-q:v', '2', thumb]);
    else copyFileSync(raw, thumb);
    result.files[`${fmt}Thumb`] = thumb;
    const sheet = join(out, `klass8-${topic.id}-${lang}-${fmt}-contact.jpg`);
    await contactSheet(final, sheet, { every: built.total > 600 ? 30 : 6, width: fmt === 'tiktok' ? 240 : 360 });
    result.files[`${fmt}Contact`] = sheet;
    onStage(`render ${fmt}`, 1, fi);
  }
  const caps = join(out, `klass8-${topic.id}-${lang}.srt`);
  writeFileSync(caps, srt(built.segments.sort((a, b) => a.at - b.at)));
  result.files.srt = caps;
  const nf = join(out, `klass8-${topic.id}-${lang}-notes.md`);
  writeFileSync(nf, notes({ topic, lang, plan: built.plan, voice, total: built.total }));
  result.files.notes = nf;
  result.report.seconds = built.total;
  result.report.loudness = await loudness(result.files[formats[0]]);
  writeFileSync(join(out, `klass8-${topic.id}-${lang}.json`), JSON.stringify(result, null, 2));
  return result;
}

export const makeCommercial = makeVideo;
