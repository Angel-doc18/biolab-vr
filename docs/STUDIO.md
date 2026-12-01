# Klass8 Video Studio

The Studio studies the Klass8 app and makes promotional and tutorial videos
for YouTube and TikTok on its own: one per night, or on request from the admin
console. This file records what was found in the repository and the server,
the recording method chosen, and how the Studio is built and operated.

## 1. What Klass8 is (from the code)

**Product.** Klass8 is a study app for secondary schools in Cameroon (Form 1
to Upper Sixth, English and French): lessons following the official
syllabuses, labelled diagrams and 3D models, practicals, Paper 1/2/3 practice,
GCE past papers (free) and Klass8 practice papers, an AI tutor that solves on
a board while explaining (voice), a teacher workspace (classes, tests, lesson
notes and plans), a parent view (children's progress, weekly report), and a
partner programme. Tagline: "Learn. Practise. Excel." Website:
https://klass8.com, web app https://klass8.com/app, Android app on Google Play
(package `com.klass8.app`).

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

Frames are taken with the DevTools screencast (JPEG frames with timestamps,
assembled by ffmpeg at a constant 30 fps), which is sharper than Playwright's
built-in VP8 video. A finger cursor, a tap ripple and smooth easing are drawn
by a small overlay injected into the page, so they appear in the footage.

## 4. Architecture

A video is **data, not code**: a *topic* (chapters, steps of small operations,
narration in English and French) drives the dry run, the narration and the
recording, so what is said and what is shown cannot drift apart.

```
studio/                      the engine (its own Docker image: Node, Playwright Chromium, ffmpeg, Piper)
  topics/                    one module per video (tutorial / commercial) + catalogue
  src/
    spec.js                  topic validation
    guard.js                 request guard: demo hosts only
    study.js                 silent dry run of a topic before recording
    script.js                narration per beat (templates; an LLM may only polish wording)
    voice.js                 Piper TTS (en_US-lessac-high, fr_FR-siwis-medium), cached
    record.js                the take: screencast frames, finger, ripple, typing, eased scrolls
    cards.js                 intro, problem/answer cards, chapter titles, closing card (HTML rendered to video)
    captions.js              word timings, karaoke ASS (2 lines max, safe areas), .srt
    audio.js                 music made with ffmpeg (pads and bells / rhythmic), ducking, -14 LUFS
    edit.js                  timeline -> TikTok 9:16 and YouTube 16:9 (device frame on a branded background), thumbnail
    pipeline.js              study -> script -> voice -> record -> edit -> deliver
    runner.js                tick every 10 minutes, night window, one job at a time, limits
  demo/                      demo stack: API copy (DEMO_MODE) + seeded template database + web build
```

**Demo environment.** A copy of the Klass8 API (same image) runs with
`DEMO_MODE=1` on an *internal* Docker network (no internet route), with a
seeded database (a fake school, teachers, students and parents with
believable Cameroonian names, classes, progress, papers) and no secrets of any
kind (no AI keys, email, payment or push). It refuses to start when demo mode
is off or when any real secret is present. A reset restores the template
database before every take (a file copy under a lock, about a second). The web
build used for the demo is exported with its API set to the demo host.

**Request guard.** The recording browser only reaches the demo hosts; every
other request (klass8.com, the live API, the internet) is aborted, and a test
proves it.

**Jobs.** Job rows live in the live database (`studio_jobs`). The worker
claims jobs through internal API endpoints with a worker token, so it never
writes to the live database itself and never sends demo traffic there. A tick
every 10 minutes starts a waiting job only inside the night window (default
22:00 to 04:00 UTC, set in the Studio tab), unless an owner pressed **Run
now**. One job at a time; `nice 19`, `ionice` idle; container limits 1.5 CPU
and 3 GB RAM (the server has only 2 vCPU, and the live sites keep priority);
refuses to start below 8 GB free disk; a job running over 3 hours fails.

**Daily planner.** At most one automatic job a day: the topic never produced
first, then the one produced longest ago. Commercials are never chosen
automatically.

**Files.** Finished files live in `/opt/klass8-studio/out` (not under the web
root), served only by a permission-checked API endpoint with HTTP Range and a
short-lived signed token for the `<video>` element; deleted after 7 days.

**Admin Studio tab.** Owners (CEO, CTO) see it and can grant it to other
admins. Catalogue, jobs (Waiting for tonight / GENERATING with a progress bar
and stage / Ready / Failed / Cancelled), request a video (topic, English or
French, TikTok and/or YouTube), Run now (owners), player, downloads,
thumbnail, captions, days left, delete. Settings: default language, daily
generation, night window. When a video is ready, every active owner gets an
email (never able to fail the video).

## 5. Honest time estimate

On this 2 vCPU server a full run of one topic in two formats is expected to
take **45 to 75 minutes** (recording in real time, then encoding). The Studio
tab says so.

## 6. Status

This document is written before the code (step 0). The sections below are
filled in as each part is built and verified.
