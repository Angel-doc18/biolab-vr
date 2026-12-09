#!/bin/sh
# Makes every account walkthrough on the server, one after the other: the
# student, the teacher, the parent and the partner (with the special
# partner). The nightly automatic video is paused meanwhile, so nothing else
# uses the demo school, and put back as it was at the end.
# Progress: /opt/klass8-studio/walkthrough.log
#   nohup sh /opt/klass8-studio/repo/studio/server/walkthrough-all.sh > /dev/null 2>&1 &
set -u
ROOT=/opt/klass8-studio
HERE=$ROOT/repo/studio/server
LOG=$ROOT/walkthrough.log
TOPICS=${*:-student-tour teacher-tour parent-tour partner-tour}
say() { echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }

# pause the nightly automatic video (settings.json in the queue), remembering how it was
docker exec klass8-studio node -e "
const fs = require('fs'); const f = '/queue/settings.json';
let s = {}; try { s = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
fs.writeFileSync('/queue/.daily-before-walkthroughs', JSON.stringify({ daily: s.daily }));
s.daily = false; fs.writeFileSync(f, JSON.stringify(s, null, 2));
" >> "$LOG" 2>&1
say "all walkthroughs: $TOPICS (nightly automatic video paused)"
for t in $TOPICS; do
  sh "$HERE/walkthrough.sh" "$t"
done
docker exec klass8-studio node -e "
const fs = require('fs'); const f = '/queue/settings.json';
let s = {}; try { s = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
let b = {}; try { b = JSON.parse(fs.readFileSync('/queue/.daily-before-walkthroughs', 'utf8')); } catch {}
if (b.daily === undefined) delete s.daily; else s.daily = b.daily;
fs.writeFileSync(f, JSON.stringify(s, null, 2)); fs.rmSync('/queue/.daily-before-walkthroughs', { force: true });
" >> "$LOG" 2>&1
say "all walkthroughs finished (nightly automatic video as before)"
