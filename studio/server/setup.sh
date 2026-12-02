#!/bin/sh
# Installs or updates the Video Studio on the Klass8 server (run as root):
#   sh /opt/klass8-studio/repo/studio/server/setup.sh [branch]              everything
#   sh /opt/klass8-studio/repo/studio/server/setup.sh [branch] containers   code + restart only
# - the code: a clone of the public repository in /opt/klass8-studio/repo
# - the tools image (Chromium, ffmpeg, Piper, voices)
# - the demo school's data files and the app's web build pointed at the demo
# - two containers on an internal network with no route to the internet:
#     klass8-studio-demo (alias "demo"): the seeded demo API + web app
#     klass8-studio: the job runner (record, voice, render, mix), uid 1000
# The live API (uid 1000 too) shares only the queue and out folders with it.
set -eu
BR=${1:-studio}
MODE=${2:-all}
ROOT=/opt/klass8-studio
mkdir -p $ROOT/queue $ROOT/out $ROOT/work
chown -R 1000:1000 $ROOT/queue $ROOT/out $ROOT/work
chmod 750 $ROOT/queue $ROOT/out $ROOT/work
cd $ROOT
if [ -d repo/.git ]; then
  git -C repo fetch -q origin "$BR" && git -C repo checkout -q -B "$BR" "origin/$BR"
else
  git clone -q -b "$BR" https://github.com/Angel-doc18/biolab-vr.git repo
fi
echo "code: $(git -C repo log -1 --format='%h %s')"

if [ "$MODE" = all ]; then
  docker build -q -t klass8-studio:latest repo/studio >/dev/null
  echo "image ready"
  # dependencies, demo data and the demo web build (CPU and memory capped)
  docker run --rm --cpus 1.5 --memory 3500m -e CI=1 -e NODE_OPTIONS=--max-old-space-size=2560 -e EXPO_PUBLIC_API_URL=http://demo:8787 \
    -v $ROOT/repo:/src -w /src node:22 sh -c '
    set -e
    npm ci --no-audit --no-fund >/dev/null 2>&1
    (cd worker && npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1)
    (cd studio && npm ci --no-audit --no-fund >/dev/null 2>&1)
    mkdir -p studio/demo/build
    NODE_PATH=node_modules node studio/demo/appdata.cjs studio/demo/build/appdata.json
    NODE_PATH=node_modules node worker/tools/build-practice.cjs studio/demo/build/practice-papers.json >/dev/null
    rm -rf /tmp/demo-web && npx expo export --platform web --output-dir /tmp/demo-web >/dev/null 2>&1
    rm -rf studio/demo/build/web && cp -r /tmp/demo-web studio/demo/build/web
    test -f studio/demo/build/web/index.html'
  echo "demo data and web build ready"
fi

docker network inspect klass8-studio-net >/dev/null 2>&1 || docker network create --internal klass8-studio-net >/dev/null
[ -f $ROOT/.demo-token ] || (head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n' > $ROOT/.demo-token && chmod 600 $ROOT/.demo-token)
TOKEN=$(cat $ROOT/.demo-token)

# The narration uses the app's own Kokoro voice server: it joins the Studio's
# internal network (the Studio still has no internet), and its key goes to the
# runner straight from the voice server's settings (never printed).
docker network connect klass8-studio-net klass8-voice >/dev/null 2>&1 || true
VK=$(grep '^VOICE_KEY=' /opt/klass8-voice/.env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"'"'"'\r')

docker rm -f klass8-studio-demo klass8-studio >/dev/null 2>&1 || true
docker run -d --name klass8-studio-demo --network klass8-studio-net --network-alias demo --restart unless-stopped \
  --cpus 0.8 --memory 900m --tmpfs /demo-data:size=300m \
  -e DEMO_MODE=1 -e DEMO_DATA=/demo-data -e DEMO_WEB_DIR=/repo/studio/demo/build/web -e DEMO_ORIGINS=http://demo:8081 -e DEMO_CONTROL_TOKEN="$TOKEN" \
  -v $ROOT/repo:/repo:ro klass8-studio:latest node /repo/studio/demo/server.mjs >/dev/null
docker run -d --name klass8-studio --network klass8-studio-net --restart unless-stopped --user 1000:1000 \
  --cpus 1.5 --memory 3g --shm-size 512m \
  -e HOME=/work -e DEMO_CONTROL_TOKEN="$TOKEN" -e STUDIO_DEMO=http://demo -e STUDIO_QUEUE=/queue -e STUDIO_OUT=/out -e STUDIO_WORK=/work \
  -e STUDIO_VOICES=/work/voices -e STUDIO_CACHE=/work/cache -e STUDIO_VOICE_URL=http://klass8-voice:8880 -e STUDIO_VOICE_KEY="$VK" \
  -v $ROOT/repo:/repo:ro -v $ROOT/queue:/queue -v $ROOT/out:/out -v $ROOT/work:/work \
  klass8-studio:latest sh -c 'mkdir -p /work/voices && cp -n /opt/voices/* /work/voices/ && node src/setup-voices.js /work/voices >/dev/null; exec nice -n 19 ionice -c3 node src/runner.js' >/dev/null
echo "studio running"
