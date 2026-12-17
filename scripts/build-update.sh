#!/bin/sh
# Builds an over-the-air update of the Google Play app from the main branch and
# publishes it (expo-updates): phones whose installed app has the same runtime
# (the fingerprint of its native parts) get it the next time they open Klass8.
# A change that needs new native parts gets a new runtime, so it only reaches
# phones through a new Google Play version; nothing breaks on the old ones.
# CPU and memory are capped like the web build, so the ebenesaid sites keep running.
# Installed on the server as /opt/klass8-web/build-update.sh:
#   sh /opt/klass8-web/build-update.sh
set -eu
W=/opt/klass8-web/ota-src
rm -rf "$W"
git clone -q --depth 1 https://github.com/Angel-doc18/biolab-vr.git "$W"
mkdir -p /var/www/klass8/ota /opt/klass8-api/data/updates
docker run --rm --cpus 1.5 --memory 3500m -e CI=1 -e EXPO_PUBLIC_STORE=play -e NODE_OPTIONS=--max-old-space-size=2560 \
  -v "$W":/src -v /var/www/klass8/ota:/ota -v /opt/klass8-api/data/updates:/meta -w /src node:22 \
  sh -c 'set -e
    npm ci --no-audit --no-fund >/dev/null 2>&1
    npx expo-updates runtimeversion:resolve --platform android > runtime.json
    RT=$(node -e "console.log(JSON.parse(require(\"fs\").readFileSync(\"runtime.json\",\"utf8\")).runtimeVersion)")
    echo "runtime $RT"
    npx expo export --platform android --output-dir dist-ota > /dev/null
    npx expo config --json --type public > expo-config.json
    node scripts/ota-publish.mjs dist-ota "$RT" /ota /meta expo-config.json'
chown -R www-data:www-data /var/www/klass8/ota
chown -R 1000:1000 /opt/klass8-api/data/updates
rm -rf "$W"
echo "update published $(date -u +%FT%TZ)"
