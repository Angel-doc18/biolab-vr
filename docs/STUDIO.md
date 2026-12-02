# Klass8 Video Studio

The Studio studies the Klass8 app and makes promotional and tutorial videos
for YouTube and TikTok on its own: one per night, or on request from the admin
console. This file records what was found in the repository and the server,
the recording method chosen, and how the Studio is built and operated.

## 1. What Klass8 is (from the code)

**Product.** Klass8 is a study app for secondary schools in Cameroon (Form 1
to Upper Sixth, English and French): lessons following the official
syllabuses, labelled diagrams and 3D models, practicals, Paper 1/2/3 practice,
Klass8 practice papers in the GCE format, an AI tutor that solves on
a board while explaining (voice), a teacher workspace (classes, tests, lesson
notes and plans), a parent view (children's progress, weekly report), and a
partner programme. Tagline: "Learn. Practise. Excel." Website:
https://klass8.com, web app https://klass8.com/app; the Android app
(`com.klass8.app`) goes to Google Play once approved.

**Roles.** student, teacher, parent, partner; admins (roles `ceo`, `cto`,
`admin`) use the admin console inside the same app.

**Brand.** Navy `#02287B`, amber `#FBAC02` (logo navy `#043480`, amber
`#FFB409`), the K8 mark and wordmark as vector paths in `src/ui/brand.js`,
fonts Inter and Manrope (Google Fonts, open licence), calm and plain wording
(no hype, no em dashes, no invented numbers).

**Mobile only.** The app is an Expo (SDK 58) React Native app. The same
screens are exported for the web with React Native Web (`expo export`,
served at `/app`), and built for Android with Gradle in GitHub Actions
(`play-bundle.yml`). There is no desktop layout.

## 2. Backend and operations (from the code and the server)

| | |
|---|---|
| API | Node.js 24, own router (`worker/src/index.js`), SQLite through `node:sqlite` (`worker/server/d1.js`), one Docker container `klass8-api` |
| Data | `/data/klass8.db` in the container's volume, backups with `VACUUM INTO` in `/data/backups` |
| Jobs | no queue: timers in `worker/server/main.js` (`daily()` at 17:00 UTC, payment checks every 3 minutes) |
| Auth | JWT sessions; admins have their own sessions and roles (`worker/src/lib/adminAuth.js`) |
| Email | Gmail SMTP (nodemailer) or Brevo, set on the CTO page (`worker/src/lib/mail.js`, `mailer.js`) |
| Voice | Kokoro TTS in the `klass8-voice` container |
| Deploy | `worker/deploy.sh api` over SSH (rebuilds the image, applies migrations); web: `/opt/klass8-web/build-web.sh` on the server; no deploy on merge |
| CI | GitHub Actions: `play-bundle.yml`, `android-release.yml` (manual) |
| Repository | **public**: no secrets, data or videos in git or in CI logs |

**Server.** Hostinger VPS: **2 vCPU** (AMD EPYC), **8 GB RAM** (about 5.8 GB
available), 96 GB disk (84 GB free), **no KVM**. It also runs another
company's production site (ebenesaid), which must never be affected.

## 3. Recording method: A (the app's web build in Chromium)

Chosen: **record the app's own web build with Playwright (Chromium) in a phone
viewport**, against a demo copy of the backend.

Why:
- The web build *is* the mobile app: the same React Native screens rendered by
  React Native Web, already used in production at klass8.com/app.
- There is no KVM on the server, so an Android emulator would be software-only:
  far too slow on 2 vCPU to record smooth video.
- Chromium gives exact control: phone viewport (390 x 844, device scale 2),
  touch emulation, a request guard, and frame capture with timestamps.
- Short clips (8 to 12 s for the commercial) start only once the screen has
  settled (no loading, no spinner); every distinct frame is kept with its time
  and the stage shows the right one for each moment. Scale 2 (780 x 1688
  frames) is used instead of 2.5: the phone is at most about 400 px wide in
  the video, so 2x is already sharper than the output.

Frames are taken with the DevTools screencast (JPEG frames with timestamps,
assembled by ffmpeg at a constant 30 fps), which is sharper than Playwright's
built-in VP8 video. A finger cursor, a tap ripple and smooth easing are drawn
by a small overlay injected into the page, so they appear in the footage.

## 4. The commercial: what it says and what proves it

Every claim is something the app does today, shown by a clip of the real app
in the demo school. No prices, user counts, testimonials or awards. Klass8 is
for every class from Form 1 to Upper Sixth, so the video is not GCE-only; the
GCE appears only where a feature is GCE-specific (the practice papers).

| Problem the user has | What Klass8 does | Screen that proves it (clip) |
|---|---|---|
| Notes scattered across old exercise books | Every lesson of the class syllabus, in order, with labelled diagrams, English or French | Home, then a lesson (`lesson`) |
| No real exam practice before the day | Full practice papers in the GCE format, answers explained, saved papers work offline | Practice papers list, Biology Paper 1 (`paper`) |
| Never sure if an answer is right | Marked at once, then solved on the board step by step | Question 7 (malaria), Correct, Board (`board`) |
| A teacher cannot follow forty students | One class view: mastery, Paper 1 scores, who has done the work | Teacher class page (`teacher`) |
| A parent cannot tell if the child revises | Study minutes, scores by subject, work due, weekly report | Parent child page (`parent`) |

Spine: hook (the pain, no logo: "Exams are coming. Your notes are everywhere.
And nobody marks your practice.") -> reveal (logo, "Learn. Practise. Excel.",
phones rise) -> the five benefits above -> who it is for (students,
teachers, parents, schools; Form 1 to Upper Sixth) -> call to action
(klass8.com/app). About 70 seconds. The Play Store is not mentioned until the
app is live there.

## 5. Architecture (as built)

```
studio/
  Dockerfile           tools image: Playwright 1.65.1 Chromium, ffmpeg, Piper + 2 voices
  server/setup.sh      installs/updates on the server (code, image, demo data, demo web build, containers)
  topics/              videos as data: commercial.js, tutorial-signup.js, index.js
  stage/stage.html     the motion stage: one page, a scene graph and seek(t)
  src/
    spec.js            topic validation (clips, scenes, ops, en + fr everywhere)
    guard.js           request guard: demo hosts only
    record.js          the phone browser: finger, ripple, typing, eased scrolls, visible-only targets
    clips.js           short settled clips, every distinct frame kept with its time
    voice.js           Piper, cached per sentence
    plan.js            scene timing from the measured voice, cues on words, layouts, captions
    render.js          Chromium at output size, seek per frame, JPEG into ffmpeg (libx264 crf 17)
    synth.js, mix.js   music and sounds made in code; ducking; two-pass loudnorm -14 LUFS
    commercial.js      makeVideo: clips -> voice -> plan -> render x2 -> mix -> mux -> thumbs, srt, notes, contact sheets
    runner.js          the queue: one job, night window or Run now, planner, limits, retention
  demo/
    seed.mjs           the demo school through the API's own routes (fresh, dated today)
    server.mjs         demo API (DEMO_MODE) + web build + reset; refuses real secrets
    appdata.cjs        the app's units, lessons and labs, for realistic progress
  test/                plan, safety (guard, demo refusal, stage, signed links, planner), seed
```

**The stage.** A single self-contained page (inline CSS and JS, local fonts:
Plus Jakarta Sans and Inter, open licences). `window.seek(t)` places every
element for time t and waits until the phone frames shown at t have decoded.
The renderer opens it in headless Chromium at the output size with every
non-file request blocked, calls seek(i/30) for every frame, takes a JPEG
(q94) and pipes it into ffmpeg. Same plan in, same video out; the sound is
laid on the same clock, so picture and voice never drift.

Visual language: deep navy gradient, three drifting soft blobs, a perspective
grid floor, 46 dust motes, vignette. CSS 3D phones (perspective 2400 px,
rims at -5/-9 px, dynamic island, glare that follows the rotation, ground
shadow) that float and turn slowly; in 16:9 a second phone sits behind (the
front one at translateZ +140). Scenes: hook (kinetic lines, key word in
amber, paper sheets tumbling behind, blur between lines), reveal (logo with
a light sweep, tagline word by word, phones rise on a spring), feature (THE
PROBLEM tag, problem struck through, headline word by word, 1 to 3 chips that
pop on the word that says them, the phone playing the real clip), roles
(phone with role chips circling in depth beside it, never over it), call to
action (logo, pulse rings, headline, URL pill). Every cut is under an amber
wipe with a cyan leading edge; the outgoing scene grows 4%, the incoming
eases from 1.05. Captions: bold white, dark outline, the spoken word in
amber, two lines at most, in the TikTok safe zone (above the bottom 20%).

**Tutorials** use the same stage: an intro, one scene per step (Step n of N,
the instruction, the phone playing that step), the call to action. The
sign-up tutorial films one continuous session (each step carries on from the
one before).

**Demo environment.** `klass8-studio-demo` runs the same API code with
`DEMO_MODE=1` (no timers, backups or limits) and a fresh database seeded
through the API's own routes before every video: Sunrise Bilingual College
(Buea), two teachers, 26 students with Cameroonian names, two parents, a
month and a half of study, quizzes, papers, practicals, class work and 247
practice papers; every address ends in `.test`. It refuses to start unless
`DEMO_MODE=1` and refuses any real secret in its environment; the API child
gets a clean environment with a random signing key. It sits on an internal
Docker network with no route to the internet, with the Studio runner.

**Jobs and files.** The admin API and the Studio share two folders and
nothing else: `/opt/klass8-studio/queue` (job files: the console writes
requests, the runner writes progress) and `/opt/klass8-studio/out` (finished
files, read-only for the API, outside any public folder). Files reach a
browser only through a 15-minute signed link, with Range for the player, and
only from inside the job's own folder. Owners get a console notice and an
email (when their login is an email address) for every finished video.

**Admin Studio tab.** The founder (CEO) and the CTO see it and can allow
other admins. Request (topic, English or French, TikTok and/or YouTube),
Start now (owners), cancel, delete, statuses with the stage and progress,
thumbnail, play, download every file, days left; settings: night window,
nightly tutorial on/off, its language.

**Limits.** One job at a time; `nice 19`, `ionice` idle; containers capped
(runner 1.5 CPU and 3 GB, demo 0.8 CPU and 900 MB); a job needs 8 GB free
disk; a job over 3 hours fails; at most one automatic job per 20 hours and
never a commercial; only the newest finished commercial per language is
kept; everything else is deleted after 7 days.

**Voice (clearer since 2026-12-02).** The narration uses the app's own Kokoro
voice server (Apache 2.0 voices: British male in English, SIWIS in French),
which joins the Studio's internal network; the Studio still has no internet,
and the server's voice key goes to the runner without ever being printed.
Piper remains the fallback. Every line goes through a clarity chain (low cut,
less boom, more presence, de-esser, gentle compression) and the music sits
lower and ducks about 15 dB under the voice.

**Feature library and requests in plain words.** `topics/library.js` holds
every benefit with the clip that proves it (lessons, sequence and end-of-term
tests, practice papers, the board, progress, English or French, teachers,
parents). The standard commercial uses five, the full commercial all eight.
In the Studio tab an owner can describe a video ("for parents: following a
child's revision", 30 s to 3 min): the API's AI picks benefits from the
library only (the runner matches the words itself when no AI answers), so a
request can change the focus and the length, never invent a claim.
Tutorials follow a real flow of the app (today: creating an account).

**The full commercial on the website.** `commercial-full` (about 100 s, both
languages, both formats) is kept for good. `server/publish-film.sh` copies
the YouTube version, its thumbnail and captions to `/var/www/klass8/media`
(outside the site folder, so site updates keep them), serves `/media/`, and
rebuilds the site on the server; the home page shows it in a 16:9 player
with an English/French switch.

**Voices (Piper fallback).** Piper (MIT). English: `en_GB-cori-high` (recordings in the public
domain). French: `fr_FR-siwis-medium` (SIWIS database, CC BY 4.0: credited in
the notes of every French video). `en_US-lessac` is not used (research-only
licence).

## 6. Operating it

- Update or install: `sh /opt/klass8-studio/repo/studio/server/setup.sh studio` (all) or `... studio containers` (code and restart only).
- Queue a video by hand: `docker exec klass8-studio sh -c "cd /repo/studio && STUDIO_QUEUE=/queue node src/enqueue.js <topic> <en|fr> now"`.
- Logs: `/opt/klass8-studio/out/<job>.log`; failures keep a screenshot in `/opt/klass8-studio/work/<job>/`.
- Tests: `cd studio && npm test` (also on every pull request).

## 7. Status (2026-12-02)

- On the server and working: demo school, recording, Kokoro voice, stage
  render (0.19 to 0.30 s per frame), sound, both formats, thumbnails,
  captions, notes, contact sheets, the queue, the Studio tab (CEO, CTO and
  allowed admins), owner notices and emails, retention and kept videos.
- Made: the English commercial (about 70 s; 28 minutes to make both
  formats), the French tutorial; the French commercial, the English
  tutorial and the full commercial in both languages are queued.
- Fixed on the way: French takes signing in through the English welcome,
  the frame clock, spinners and loading pages in footage (cut out), taps
  waiting for network silence, a demo reset that killed the new API.
- Not built: a GitHub Actions workflow to operate the server (it needs an SSH
  key stored on GitHub, which needs the owner's approval).
- Imperfect: the TikTok phone is about a third of the width (the safe zones
  leave room for little else); tutorials cover one flow so far.
