// ffmpeg / ffprobe, at low priority (the live product always comes first).
import { spawn } from 'node:child_process';

const FFMPEG = process.env.STUDIO_FFMPEG || 'ffmpeg';
const FFPROBE = process.env.STUDIO_FFPROBE || 'ffprobe';
// on Linux the worker itself runs under nice 19 / ionice idle (see the Dockerfile);
// threads stay low so encoding never takes both CPUs
const THREADS = process.env.STUDIO_THREADS || '2';

function exec(bin, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err = (err + d).slice(-6000)));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve({ out, err }) : reject(new Error(`${bin} failed (${code}): ${err.split('\n').filter(Boolean).slice(-4).join(' | ')}`))));
  });
}

export const run = (args) => exec(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-threads', THREADS, ...args]);
export const runVerbose = (args) => exec(FFMPEG, ['-hide_banner', '-y', '-threads', THREADS, ...args]);

export async function duration(file) {
  const { out } = await exec(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number(out.trim()) || 0;
}
