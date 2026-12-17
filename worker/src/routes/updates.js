// Over-the-air updates of the Android app (expo-updates, Expo Updates protocol 1).
// GET /v1/updates/manifest: the phone sends its platform and runtime (the
// fingerprint of its native app) and gets the newest update made for exactly
// that runtime, or "no update". The update files themselves are served by
// nginx from /ota/ (content-addressed, cached forever), so this route only
// reads two small files.
// Published by scripts/ota-publish.mjs into <DATA_DIR>/updates/<runtime>/.
// Emergency switch: a file named "rollback" in that folder sends every phone
// of that runtime back to the version built into the app.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RUNTIME = /^[A-Za-z0-9._-]{1,100}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const cache = new Map(); // file -> { mtime, value }
const unknown = new Set(); // runtimes asked for that have no update yet (logged once each)

function readCached(file, parse) {
  const st = statSync(file);
  const hit = cache.get(file);
  if (hit && hit.mtime === st.mtimeMs) return hit.value;
  const value = parse(readFileSync(file, 'utf8'));
  cache.set(file, { mtime: st.mtimeMs, value });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return value;
}

function multipart(name, body) {
  const boundary = `k8${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const text =
    `--${boundary}\r\n` +
    `content-type: application/json; charset=utf-8\r\n` +
    `content-disposition: form-data; name="${name}"\r\n\r\n` +
    `${JSON.stringify(body)}\r\n` +
    `--${boundary}--\r\n`;
  return new Response(text, {
    status: 200,
    headers: {
      'content-type': `multipart/mixed; boundary=${boundary}`,
      'expo-protocol-version': '1',
      'expo-sfv-version': '0',
      'cache-control': 'private, max-age=0',
    },
  });
}

const plain = (status, text) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function updateManifest(request, env) {
  const h = request.headers;
  const platform = h.get('expo-platform');
  const runtime = h.get('expo-runtime-version') || '';
  if (platform !== 'android') return plain(400, 'Only Android receives updates.');
  if (!RUNTIME.test(runtime)) return plain(400, 'No runtime version.');
  if (Number(h.get('expo-protocol-version') || 0) < 1) return plain(406, 'Update the app.');
  const dir = join(env.DATA_DIR || '/data', 'updates', runtime);
  if (existsSync(join(dir, 'rollback'))) {
    return multipart('directive', { type: 'rollBackToEmbedded', parameters: { commitTime: new Date(statSync(join(dir, 'rollback')).mtimeMs).toISOString() } });
  }
  let id = null;
  try {
    id = readCached(join(dir, 'latest'), (t) => t.trim());
  } catch {
    id = null;
  }
  if (!id || !UUID.test(id)) {
    if (!unknown.has(runtime) && unknown.size < 50) {
      unknown.add(runtime);
      console.log('ota_no_update_for_runtime', runtime);
    }
    return multipart('directive', { type: 'noUpdateAvailable' });
  }
  if (h.get('expo-current-update-id') === id) return multipart('directive', { type: 'noUpdateAvailable' });
  let u;
  try {
    u = readCached(join(dir, `${id}.json`), JSON.parse);
  } catch {
    return multipart('directive', { type: 'noUpdateAvailable' });
  }
  const base = `${(env.PUBLIC_URL || 'https://klass8.com').replace(/\/$/, '')}/ota/${runtime}/${id}/`;
  const asset = ({ path, ...a }) => ({ ...a, url: base + path });
  return multipart('manifest', {
    id: u.id,
    createdAt: u.createdAt,
    runtimeVersion: runtime,
    launchAsset: asset(u.launchAsset),
    assets: u.assets.map(asset),
    metadata: {},
    extra: { expoClient: u.expoClient },
  });
}
