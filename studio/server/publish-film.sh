#!/bin/sh
# Puts the full commercial on the public website (home page, 16:9), for good.
#   sh /opt/klass8-studio/repo/studio/server/publish-film.sh <english job id> <french job id>
# - copies the YouTube version, its thumbnail and captions (WebVTT) into
#   /var/www/klass8/media (outside the site folder, so site updates keep them)
# - serves /media/ from there (nginx; tested before the reload)
# - builds the website on this server from the Studio's copy of the repo and
#   swaps it in, as website/deploy.sh does
set -eu
EN=$1
FR=$2
OUT=/opt/klass8-studio/out
MEDIA=/var/www/klass8/media
mkdir -p $MEDIA
for pair in "en:$EN" "fr:$FR"; do
  l=${pair%%:*}
  j=${pair#*:}
  d=$OUT/$j
  # the job's files (film or full commercial): klass8-<topic>-<lang>-youtube.mp4 ...
  v=$(ls $d/klass8-*-$l-youtube.mp4 | head -1)
  test -f "$v"
  stem=${v%-youtube.mp4}
  # a lighter copy for the website (same 1080p picture, about 3 Mbit/s, fast
  # start) so it plays on mobile data; the master stays in the job folder
  mkdir -p /opt/klass8-studio/work/web-film
  docker run --rm --cpus 1 -v $d:/in:ro -v /opt/klass8-studio/work/web-film:/out klass8-studio:latest \
    ffmpeg -hide_banner -loglevel error -y -i "/in/$(basename $v)" \
    -c:v libx264 -preset slow -crf 24 -profile:v high -pix_fmt yuv420p -maxrate 3000k -bufsize 6000k \
    -c:a aac -b:a 128k -movflags +faststart /out/klass8-everything-$l.mp4
  test -s /opt/klass8-studio/work/web-film/klass8-everything-$l.mp4
  cp /opt/klass8-studio/work/web-film/klass8-everything-$l.mp4 $MEDIA/klass8-everything-$l.mp4.new && mv $MEDIA/klass8-everything-$l.mp4.new $MEDIA/klass8-everything-$l.mp4
  cp "$stem-youtube-thumbnail.jpg" $MEDIA/klass8-everything-$l.jpg
  docker run --rm -v $d:/in:ro -v $MEDIA:/out klass8-studio:latest ffmpeg -hide_banner -loglevel error -y -i "/in/$(basename $stem).srt" /out/klass8-everything-$l.vtt
done
chmod -R a+rX $MEDIA
echo "media: $(ls $MEDIA | tr '\n' ' ')"

CONF=/etc/nginx/sites-enabled/klass8
if ! grep -q 'location \^~ /media/' $CONF; then
  cp $CONF /root/klass8-nginx.before-media
  sed -i 's#^\(\s*\)location \^~ /img/ {#\1location ^~ /media/ {\n\1    alias /var/www/klass8/media/;\n\1    add_header Cache-Control "public, max-age=86400";\n\1}\n\1location ^~ /img/ {#' $CONF
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx
    echo "nginx: /media/ added"
  else
    cp /root/klass8-nginx.before-media $CONF
    echo "nginx: test failed, change undone" >&2
    exit 1
  fi
fi

cd /opt/klass8-studio
git -C repo fetch -q origin studio && git -C repo checkout -q -B studio origin/studio
# Node 24 (the API's image), as the site is built elsewhere
docker run --rm --user 0 --entrypoint node --cpus 1 --memory 1500m -v /opt/klass8-studio/repo:/src -w /src/website klass8-api:latest build.js >/dev/null 2>&1
test -f repo/website/dist/index.html
grep -q film-video repo/website/dist/index.html
rm -rf /var/www/klass8/site.new && cp -r repo/website/dist /var/www/klass8/site.new && chmod -R a+rX /var/www/klass8/site.new
rm -rf /var/www/klass8/site.old
[ -d /var/www/klass8/site ] && mv /var/www/klass8/site /var/www/klass8/site.old
mv /var/www/klass8/site.new /var/www/klass8/site
install -m 644 /var/www/klass8/site/download.html /var/www/klass8/download/index.html
echo "site updated $(date -u +%FT%TZ)"
