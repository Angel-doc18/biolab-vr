#!/bin/sh
# Puts a finished Studio video on the videos page of the public website
# (klass8.com/videos), with its poster, captions and chapters; viewers can
# watch, like, comment and download it.
#   sh /opt/klass8-studio/repo/studio/server/publish-video.sh <job id> [slug] [position] [audience]
#   NO_COPY=1 sh ... <job id>   refreshes only the title, summary and chapters
# - a lighter web copy (720p, fast start) goes to /var/www/klass8/media/videos/<slug>.mp4,
#   with <slug>.jpg (poster) and <slug>.vtt (captions); the master stays in the job folder
# - the video is added to (or updated on) the page through the API's database;
#   its views, likes, downloads and comments are kept when it is updated
# Run again with the same slug to replace a video.
set -eu
JOB=$1
OUT=/opt/klass8-studio/out
REPO=/opt/klass8-studio/repo
MEDIA=/var/www/klass8/media/videos
WORK=/opt/klass8-studio/work/web-videos
d=$OUT/$JOB
v=$(ls $d/klass8-*-youtube.mp4 2>/dev/null | head -1)
test -f "$v" || { echo "no YouTube video in $d" >&2; exit 1; }
stem=${v%-youtube.mp4}            # .../klass8-student-tour-en
base=$(basename "$stem")          # klass8-student-tour-en
LANG_=${base##*-}
TOPIC=${base#klass8-}
TOPIC=${TOPIC%-$LANG_}
case $TOPIC in
  film) DEF_SLUG=klass8-everything; DEF_POS=5; DEF_AUD=everyone ;;
  student-tour) DEF_SLUG=student-account; DEF_POS=10; DEF_AUD=student ;;
  teacher-tour) DEF_SLUG=teacher-account; DEF_POS=20; DEF_AUD=teacher ;;
  parent-tour) DEF_SLUG=parent-account; DEF_POS=30; DEF_AUD=parent ;;
  partner-tour) DEF_SLUG=partner-account; DEF_POS=40; DEF_AUD=partner ;;
  *) DEF_SLUG=$TOPIC; DEF_POS=100; DEF_AUD=everyone ;;
esac
[ "$LANG_" = en ] || DEF_SLUG=$DEF_SLUG-$LANG_
SLUG=${2:-$DEF_SLUG}
POS=${3:-$DEF_POS}
AUD=${4:-$DEF_AUD}
echo "$JOB -> $SLUG ($TOPIC, $LANG_)"

mkdir -p $MEDIA $WORK
if [ "${NO_COPY:-}" = 1 ] && [ -s $MEDIA/$SLUG.mp4 ]; then
  # NO_COPY=1: only the title, summary and chapters on the page are refreshed
  echo "keeping the files already on the site"
else
  # the web copy: 720p, about 1.5 Mbit/s, fast start, so it plays and downloads on mobile data
  docker run --rm --cpus 1 -v $d:/in:ro -v $WORK:/out klass8-studio:latest \
    ffmpeg -hide_banner -loglevel error -y -i "/in/$(basename $v)" \
    -vf "scale=-2:720" -c:v libx264 -preset medium -crf 26 -profile:v high -pix_fmt yuv420p -maxrate 1500k -bufsize 3000k \
    -c:a aac -b:a 96k -movflags +faststart /out/$SLUG.mp4
  test -s $WORK/$SLUG.mp4
  cp $WORK/$SLUG.mp4 $MEDIA/$SLUG.mp4.new && mv $MEDIA/$SLUG.mp4.new $MEDIA/$SLUG.mp4
  cp "$stem-youtube-thumbnail.jpg" $MEDIA/$SLUG.jpg
  docker run --rm -v $d:/in:ro -v $MEDIA:/out klass8-studio:latest ffmpeg -hide_banner -loglevel error -y -i "/in/$base.srt" /out/$SLUG.vtt
fi
SECONDS_=$(docker run --rm -v $MEDIA:/w:ro klass8-studio:latest ffprobe -v error -show_entries format=duration -of csv=p=0 /w/$SLUG.mp4)
BYTES=$(stat -c %s $MEDIA/$SLUG.mp4)
chmod -R a+rX /var/www/klass8/media

# title and summary from the topic; chapters from the video's notes (## Scenes)
META=$(docker exec klass8-studio node --input-type=module -e "
const { TOPICS } = await import('/repo/studio/topics/index.js');
const t = TOPICS['$TOPIC'] || {};
const tr = (x) => (x && typeof x === 'object' ? x['$LANG_'] || x.en : x) || '';
console.log(JSON.stringify({ title: tr(t.title), summary: tr(t.summary) }));")
python3 - "$d/$base-notes.md" "$META" "$SLUG" "$AUD" "$LANG_" "$SECONDS_" "$BYTES" "$POS" > $WORK/$SLUG.json <<'PY'
import json, re, sys
notes, meta, slug, aud, lang, secs, size, pos = sys.argv[1:9]
meta = json.loads(meta)
chapters, on = [], False
for line in open(notes, encoding='utf8'):
    if line.startswith('## '):
        on = line.strip() == '## Scenes'
        continue
    m = re.match(r'- (\d+):(\d\d) (\w+): (.*)', line.strip()) if on else None
    if m and m.group(3) in ('feature', 'reveal'):
        t = int(m.group(1)) * 60 + int(m.group(2))
        title = 'Introduction' if m.group(3) == 'reveal' else re.sub(r'\s*\(problem:.*$', '', m.group(4))
        chapters.append([t, title])
# the opening (hook, logo) is one chapter from 0:00; no title twice in a row
if chapters and chapters[0][1] == 'Introduction':
    chapters[0][0] = 0
elif chapters and chapters[0][0] > 0:
    chapters.insert(0, [0, 'Introduction'])
chapters = [c for i, c in enumerate(chapters) if i == 0 or c[1] != chapters[i - 1][1]]
print(json.dumps({'slug': slug, 'title': meta['title'] or slug, 'summary': meta['summary'], 'audience': aud, 'lang': lang,
                  'seconds': float(secs), 'bytes': int(size), 'chapters': chapters, 'position': int(pos)}))
PY
docker cp $REPO/worker/tools/video-publish.mjs klass8-api:/tmp/video-publish.mjs
docker cp $WORK/$SLUG.json klass8-api:/tmp/video-$SLUG.json
docker exec klass8-api node /tmp/video-publish.mjs /tmp/video-$SLUG.json
echo "on the site: https://klass8.com/videos#$SLUG ($(du -h $MEDIA/$SLUG.mp4 | cut -f1))"
