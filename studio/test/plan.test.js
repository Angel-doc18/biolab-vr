// The plan builder: both languages and formats, contiguous scenes, chips on
// their cue words, captions never across a cut, a 55 to 85 s commercial.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from 'node:path';
import commercial from '../topics/commercial.js';
import tutorial from '../topics/tutorial-signup.js';
import { buildPlan, buildTutorialPlan, cueTime, thumbPlan } from '../src/plan.js';

process.env.STUDIO_APP = join(process.cwd(), '..');
// a voice-over whose length follows its text (about 14 characters a second)
const said = (text) => ({ file: 'x.wav', text, duration: Math.max(0.8, text.length / 14) });
const tr = (v, lang) => (typeof v === 'string' ? v : v[lang]);
function commercialVoice(lang) {
  return {
    hook: commercial.hook.map((l) => said(tr(l.text, lang))),
    reveal: said(tr(commercial.reveal.say, lang)),
    features: commercial.features.map((f) => said(tr(f.say, lang))),
    roles: said(tr(commercial.roles.say, lang)),
    cta: said(tr(commercial.cta.say, lang)),
  };
}
const fakeClips = (topic) => Object.fromEntries(Object.keys(topic.clips).map((id) => [id, { dur: 10, frames: [{ t: 0, f: '0000.jpg' }] }]));

for (const lang of ['en', 'fr']) {
  for (const fmt of ['tiktok', 'youtube']) {
    test(`commercial plan ${lang} ${fmt}`, () => {
      const voice = commercialVoice(lang);
      const { plan, voiceAt, sfx, total } = buildPlan({ topic: commercial, lang, fmt, voice, clips: fakeClips(commercial) });
      assert.ok(total >= 55 && total <= 85, `length ${total} s`);
      assert.equal(plan.scenes[0].start, 0);
      for (let i = 1; i < plan.scenes.length; i++) assert.equal(plan.scenes[i].start, plan.scenes[i - 1].end, 'scenes are contiguous');
      assert.ok(Math.abs(plan.scenes.at(-1).end - total) < 0.001);
      assert.deepEqual(plan.cuts, plan.scenes.slice(1).map((s) => Number(s.start.toFixed(3))));
      assert.deepEqual(plan.scenes.map((s) => s.type), ['hook', 'reveal', ...commercial.features.map(() => 'feature'), 'roles', 'cta']);
      // every voice line starts inside its scene and ends before the scene does
      for (const v of voiceAt) {
        const sc = plan.scenes.find((s) => v.at >= s.start && v.at < s.end);
        assert.ok(sc, `voice at ${v.at} is in a scene`);
        assert.ok(v.at + v.duration <= sc.end + 1e-6, `voice "${v.text.slice(0, 30)}" fits its scene`);
      }
      // chips: inside the scene, in order, on their cue word when the voice says it
      plan.scenes.filter((s) => s.type === 'feature').forEach((s, fi) => {
        const f = commercial.features[fi];
        const v = voice.features[fi];
        let prev = 0;
        s.chips.forEach((c, k) => {
          assert.ok(c.at > prev && c.at < s.end - s.start, 'chip inside its scene, after the one before');
          prev = c.at;
          const hit = cueTime(v.text, v.duration, tr(f.chips[k].cue, lang));
          if (hit != null && k === 0) assert.ok(Math.abs(c.at - (1.15 + hit)) < 1e-6 || c.at >= 1.55 + 0.45, 'first chip on its word (or after the headline)');
        });
        assert.equal(s.chips.length, f.chips.length);
      });
      // one pop per chip, one whoosh per cut
      const chips = plan.scenes.reduce((a, s) => a + (s.chips?.length || 0), 0);
      assert.equal(sfx.filter((e) => e.kind === 'pop').length, chips);
      assert.equal(sfx.filter((e) => e.kind === 'whoosh').length, plan.cuts.length);
      // captions never cross a cut, never overlap
      for (const c of plan.captions) {
        assert.ok(c.end > c.start);
        assert.ok(!plan.cuts.some((cut) => c.start < cut && c.end > cut), `caption "${c.words.map((w) => w.w).join(' ')}" crosses a cut`);
      }
      for (let i = 1; i < plan.captions.length; i++) assert.ok(plan.captions[i].start >= plan.captions[i - 1].end - 1e-6);
      // at most two lines per caption page
      for (const c of plan.captions) assert.ok(c.words.filter((w) => w.br).length <= 1);
      assert.ok(plan.logo.parts.length >= 5, 'the logo is read from the app');
    });
  }
  test(`tutorial plan ${lang}`, () => {
    const voice = { intro: said(tr(tutorial.intro.say, lang)), steps: tutorial.steps.map((s) => said(tr(s.say, lang))), cta: said(tr(tutorial.cta.say, lang)) };
    const { plan, total } = buildTutorialPlan({ topic: tutorial, lang, fmt: 'tiktok', voice, clips: fakeClips(tutorial) });
    assert.equal(plan.scenes.length, tutorial.steps.length + 2);
    for (let i = 1; i < plan.scenes.length; i++) assert.equal(plan.scenes[i].start, plan.scenes[i - 1].end);
    assert.ok(plan.scenes.filter((s) => s.type === 'feature').every((s, i) => s.end - s.start >= 10 + 0.45 && s.tagText.includes(String(i + 1))), 'each step shows its whole clip');
    assert.ok(total > 60 && total < 200);
  });
}

test('thumbnail plan uses the topic clips', () => {
  const p = thumbPlan({ topic: tutorial, lang: 'fr', fmt: 'youtube', clips: fakeClips(tutorial) });
  assert.equal(p.scenes[0].clip, 'done');
  assert.equal(p.scenes[0].clipAt, 9.85, 'the end of the clip');
  assert.equal(p.scenes[0].title, tutorial.thumb.title.fr);
});

test('loading moments are cut out of a clip', async () => {
  const { busySpans, squeeze } = await import('../src/clips.js');
  const samples = [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84].map((t, i) => ({ t, b: i >= 2 && i <= 4 }));
  const spans = busySpans(samples, 0);
  assert.deepEqual(spans, [[0.24, 0.6]]);
  const frames = [0, 0.1, 0.3, 0.5, 0.7, 0.9].map((t) => ({ t }));
  const sq = squeeze(frames, spans, [0.8]);
  assert.deepEqual(sq.frames.map((f) => Number(f.t.toFixed(2))), [0, 0.1, 0.34, 0.54]);
  assert.equal(Number(sq.removed.toFixed(2)), 0.36);
  assert.equal(Number(sq.times[0].toFixed(2)), 0.44);
  // a spinner at the very start: the clip still begins at 0
  const s2 = squeeze([{ t: 0 }, { t: 0.2 }, { t: 0.5 }], [[0, 0.3]]);
  assert.equal(s2.frames[0].t, 0);
  assert.equal(s2.frames.length, 1 + 0);
});

test('the full commercial and asked-for commercials come from the library', async () => {
  const { compose, pickFeatures, ORDER } = await import('../topics/library.js');
  const { validate } = await import('../src/spec.js');
  const full = (await import('../topics/commercial-full.js')).default;
  assert.deepEqual(validate(full), []);
  assert.equal(full.features.length, ORDER.length);
  const voice = { hook: full.hook.map((l) => said(l.text.en)), reveal: said(full.reveal.say.en), features: full.features.map((f) => said(f.say.en)), roles: said(full.roles.say.en), cta: said(full.cta.say.en) };
  const { total } = buildPlan({ topic: full, lang: 'en', fmt: 'youtube', voice, clips: fakeClips(full) });
  assert.ok(total > 85 && total < 150, `full ${total} s`);
  // "focus on teachers and parents, 45 seconds": both asked-for features first
  const ids = pickFeatures('A video for teachers and parents', 45);
  assert.deepEqual(ids.slice(0, 2).sort(), ['parent', 'teacher']);
  assert.ok(ids.length >= 2 && ids.length <= 3);
  assert.deepEqual(validate(compose({ id: 'commercial-custom', features: ids })), []);
});
