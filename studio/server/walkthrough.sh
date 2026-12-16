#!/bin/sh
# Makes one walkthrough video on the server from start to finish, with no
# one watching (run with nohup; the person who asked can switch their own
# machine off):
#   1. passes over the steps that use the AI: each pass writes down the AI
#      requests the demo cannot answer yet, the live API answers them once
#      with the real AI (worker/tools/ai-fill.mjs), and the demo gets those
#      answers; until nothing is missing (at most 4 passes)
#   2. the video itself: queued as a Studio job (recording with the tutor's
#      voice, voice-over, YouTube render), kept for good; this script waits
#      until it is made, so walkthrough-all.sh can make the next one after it.
# Progress: /opt/klass8-studio/walkthrough.log
#   nohup sh /opt/klass8-studio/repo/studio/server/walkthrough.sh [topic] > /dev/null 2>&1 &
# Switches (environment):
#   ONLY_AI=1     only the AI passes (to check the answers before filming)
#   SKIP_AI=1     no AI passes (the answers are already stored)
#   NO_PUBLISH=1  keep the video in the Studio, off klass8.com/videos
set -u
TOPIC=${1:-student-tour}
ROOT=/opt/klass8-studio
BUILD=$ROOT/repo/studio/demo/build
LOG=$ROOT/walkthrough.log
# the steps of each walkthrough that ask the AI (a step that depends on an
# earlier one in the same take needs that one too)
case "$TOPIC" in
  student-tour) DEFAULT_AI=lesson,listen,diagram,label,practical,workspace,chat,paper2,board,written ;;
  teacher-tour) DEFAULT_AI=ttest,tapprove,tassist ;;
  parent-tour) DEFAULT_AI=phelp ;;
  tutor-diagram) DEFAULT_AI=open,explain,labels ;;
  tutor-board) DEFAULT_AI=open,type,solve ;;
  tutor-experiment) DEFAULT_AI=open,whole,starch,sugar,protein,fat ;;
  *) DEFAULT_AI= ;;
esac
AI_CLIPS=${AI_CLIPS:-$DEFAULT_AI}
[ "${SKIP_AI:-}" = 1 ] && AI_CLIPS=
say() { echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }

say "start: $TOPIC"
if [ -n "$AI_CLIPS" ]; then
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
else
  say "no AI passes for $TOPIC: straight to the video"
fi
if [ "${ONLY_AI:-}" = 1 ]; then say "AI passes of $TOPIC done (no video asked)"; exit 0; fi
JOB=$(docker exec klass8-studio sh -c "cd /repo/studio && STUDIO_QUEUE=/queue node src/enqueue.js $TOPIC en now keep" 2>> "$LOG" | tail -1)
say "the video: queued as $JOB"
# wait for it (the Studio makes one video at a time; at most 17 hours)
i=0
while [ $i -lt 1020 ]; do
  status=$(docker exec klass8-studio node -e "try{console.log(JSON.parse(require('fs').readFileSync('/queue/$JOB.json','utf8')).status)}catch{console.log('missing')}" 2>/dev/null)
  case "$status" in
    ready)
      say "done: $TOPIC is made (see the Studio tab, or $ROOT/out)"
      # straight onto the videos page of the website (unless held back)
      if [ "${NO_PUBLISH:-}" = 1 ]; then say "kept in the Studio, not published: $TOPIC ($JOB)"; exit 0; fi
      if sh $ROOT/repo/studio/server/publish-video.sh "$JOB" >> $ROOT/walkthrough.log 2>&1; then say "published: $TOPIC is on klass8.com/videos"; else say "publishing $TOPIC failed (see above)"; fi
      exit 0 ;;
    failed|deleted|missing) say "the video of $TOPIC did not finish: $status (see $ROOT/out/$JOB.log)"; exit 1 ;;
  esac
  sleep 60
  i=$((i + 1))
done
say "gave up waiting for $TOPIC after 17 hours"
exit 1
