// The screencast sends a frame only when the screen changes. Each frame is
// held until the next one, then everything is set to a constant 30 fps.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './ff.js';

export async function framesToClip(frames, end, out, dir, fps = 30) {
  if (!frames.length) throw new Error('The take has no frames: the screen never drew.');
  const lines = [];
  frames.forEach((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t : end;
    const d = Math.max(0.001, next - f.t); // fast bursts keep their real timing; fps= drops the extra frames
    lines.push(`file '${f.file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`, `duration ${d.toFixed(4)}`);
  });
  // the concat demuxer ignores the last duration unless the file is repeated
  lines.push(`file '${frames[frames.length - 1].file.replace(/\\/g, '/')}'`);
  const list = join(dir, 'frames.txt');
  writeFileSync(list, lines.join('\n'));
  await run(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=${fps},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-movflags', '+faststart', out]);
  return out;
}
