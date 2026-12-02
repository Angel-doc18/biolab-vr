// Runs the demo stack on this computer for development, with a clean
// environment (only what the demo needs), API on 8788 for the Expo web dev
// server on 8082.   node studio/dev/demo-local.mjs <dataDir>
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const p = spawn(process.execPath, [join(here, '..', 'demo', 'server.mjs')], {
  env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, DEMO_MODE: '1', DEMO_DATA: process.argv[2], DEMO_API_PORT: '8788', DEMO_CONTROL_PORT: '8790', DEMO_ORIGINS: 'http://localhost:8082', DEMO_CONTROL_TOKEN: 'local-dev-control' },
  stdio: 'inherit',
});
p.on('exit', (c) => process.exit(c ?? 0));
