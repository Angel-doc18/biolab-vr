// Publishes one over-the-air update of the Android app (expo-updates, the
// Expo Updates protocol): the output of `expo export --platform android`
// becomes an update of its runtime (the fingerprint of the native app it fits).
//   files: <files root>/<runtime>/<id>/...   served by nginx at /ota/ (kept forever)
//   meta:  <meta root>/<runtime>/<id>.json  the manifest, read by the API
//          <meta root>/<runtime>/latest     the id phones of that runtime get
// A phone only ever receives an update made for exactly its runtime, so
// JavaScript that needs native code the phone does not have never reaches it.
//   node scripts/ota-publish.mjs <export dir> <runtime> <files root> <meta root> <expo config json>
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [dir, runtime, filesRoot, metaRoot, configFile] = process.argv.slice(2);
if (!dir || !/^[A-Za-z0-9._-]{1,100}$/.test(runtime || '') || !filesRoot || !metaRoot || !configFile) {
  console.error('usage: node scripts/ota-publish.mjs <export dir> <runtime> <files root> <meta root> <expo config json>');
  process.exit(2);
}

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
  json: 'application/json', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', txt: 'text/plain',
};

const meta = JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8'));
const android = meta.fileMetadata?.android;
if (!android?.bundle) throw new Error('metadata.json has no Android bundle');
const expoClient = JSON.parse(fs.readFileSync(configFile, 'utf8'));

const id = crypto.randomUUID();
const out = path.join(filesRoot, runtime, id);
fs.mkdirSync(out, { recursive: true });

// each file: copied, with the hashes the protocol asks for (sha256 base64url, md5 key)
const file = (rel, contentType, ext) => {
  const from = path.join(dir, rel);
  const bytes = fs.readFileSync(from);
  fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true });
  fs.copyFileSync(from, path.join(out, rel));
  return {
    hash: crypto.createHash('sha256').update(bytes).digest('base64url'),
    key: crypto.createHash('md5').update(bytes).digest('hex'),
    contentType,
    fileExtension: ext,
    path: rel.split(path.sep).join('/'),
  };
};

const launchAsset = file(android.bundle, 'application/javascript', '.bundle');
const assets = (android.assets || []).map((a) => file(a.path, MIME[a.ext] || 'application/octet-stream', `.${a.ext}`));
const update = { id, createdAt: new Date().toISOString(), runtimeVersion: runtime, launchAsset, assets, expoClient };

const metaDir = path.join(metaRoot, runtime);
fs.mkdirSync(metaDir, { recursive: true });
fs.writeFileSync(path.join(metaDir, `${id}.json`), JSON.stringify(update));
// the switch is one rename, so a phone never reads a half-written "latest"
fs.writeFileSync(path.join(metaDir, 'latest.tmp'), id);
fs.renameSync(path.join(metaDir, 'latest.tmp'), path.join(metaDir, 'latest'));
console.log(`published update ${id} for runtime ${runtime}: bundle + ${assets.length} assets`);
