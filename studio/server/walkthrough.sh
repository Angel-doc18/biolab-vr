#!/bin/sh
# Makes the student walkthrough on the server from start to finish, with no
# one watching (run with nohup; the person who asked can switch their own
# machine off):
#   1. passes over the steps that use the AI: each pass writes down the AI
#      requests the demo cannot answer yet, the live API answers them once
#      with the real AI (worker/tools/ai-fill.mjs), and the demo gets those
#      answers; until nothing is missing (at most 4 passes)
#   2. the video itself: queued as a Studio job (recording with the tutor's
#      voice, voice-over, YouTube render), kept for good.
# Progress: /opt/klass8-studio/walkthrough.log
#   nohup sh /opt/klass8-studio/repo/studio/server/walkthrough.sh [topic] > /dev/null 2>&1 &
set -u
TOPIC=${1:-student-tour}
ROOT=/opt/klass8-studio
BUILD=$ROOT/repo/studio/demo/build
LOG=$ROOT/walkthrough.log
AI_CLIPS=${AI_CLIPS:-lesson,listen,diagram,label,practical,workspace,chat,paper2,board,written}
say() { echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }

say "start: $TOPIC"
for pass in 1 2 3 4; do
  docker exec klass8-studio-demo sh -c 'rm -f /demo-data/ai-misses.jsonl' 2>/dev/null
  say "pass $pass: recording the steps that use the AI ($AI_CLIPS)"
  docker exec klass8-studio node /repo/studio/dev/record-pass.mjs "$TOPIC" en "$AI_CLIPS" /work/walkthrough-pass >> "$LOG" 2>&1
  docker exec klass8-studio-demo sh -c 'cat /demo-data/ai-misses.jsonl 2>/dev/null' > /tmp/k8-misses.jsonl
  n=$(grep -c . /tmp/k8-misses.jsonl)
  say "pass $pass: $n AI requests to answer"
  [ "$n" -eq 0 ] && break
  docker cp /tmp/k8-misses.jsonl klass8-api:/tmp/ai-misses.jsonl
  docker cp "$ROOT/repo/worker/tools/ai-fill.mjs" klass8-api:/tmp/ai-fill.mjs
  [ -f "$BUILD/ai-fixtures.json" ] && docker cp "$BUILD/ai-fixtures.json" klass8-api:/tmp/ai-fixtures.json
  [ -f "$BUILD/ai-replies.json" ] && docker cp "$BUILD/ai-replies.json" klass8-api:/tmp/ai-replies.json
  docker exec -u 0 klass8-api node /tmp/ai-fill.mjs /tmp/ai-misses.jsonl /tmp/ai-fixtures.json /tmp/ai-replies.json >> "$LOG" 2>&1
  docker cp klass8-api:/tmp/ai-fixtures.json "$BUILD/ai-fixtures.json"
  docker cp klass8-api:/tmp/ai-replies.json "$BUILD/ai-replies.json" 2>/dev/null
  chmod 644 "$BUILD"/ai-*.json 2>/dev/null
  docker exec -u 0 klass8-api rm -f /tmp/ai-misses.jsonl /tmp/ai-fill.mjs /tmp/ai-fixtures.json /tmp/ai-replies.json
  rm -f /tmp/k8-misses.jsonl
done
say "the video: queued"
docker exec klass8-studio sh -c "cd /repo/studio && STUDIO_QUEUE=/queue node src/enqueue.js $TOPIC en now keep" >> "$LOG" 2>&1
say "done: the Studio makes the video now (see the Studio tab, or $ROOT/out)"
