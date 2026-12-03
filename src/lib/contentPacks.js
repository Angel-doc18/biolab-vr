// Lessons written or completed by Klass8 after this version of the app came
// out (the lesson engine; approved by a person): one pack per subject, kept on
// the phone and merged over the app's own lessons each time it starts. When
// the server has a newer pack for one of the student's subjects, it is
// downloaded (lesson text is small) and merged at once. No app update needed.
import { Platform } from 'react-native';
import { get } from '../api/client';
import { addLessons } from '../data/lessons';
import { addUnits } from '../data/units';
import { chosenSubjects } from '../data/subjects';

const kept = new Map(); // subject -> version merged in this session

function folder() {
  const { Directory, Paths } = require('expo-file-system');
  const dir = new Directory(Paths.document, 'content');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}
const apply = (pack) => {
  addUnits(pack.units || []);
  addLessons(pack.lessons || []);
  kept.set(pack.subject, pack.version || 0);
};

// The packs kept on this phone, merged (at start, offline too).
export async function applyKeptContent() {
  if (Platform.OS === 'web') return 0;
  let n = 0;
  try {
    for (const f of folder().list()) {
      if (!String(f.name || f.uri).endsWith('.json')) continue;
      try {
        apply(JSON.parse(await f.text()));
        n += 1;
      } catch {
        // a damaged pack: fetched again below
      }
    }
  } catch {
    // no packs yet
  }
  return n;
}

// Newer packs for the student's subjects; true when something new was merged.
export async function syncContent(user) {
  if (!user) return false;
  const { versions } = await get('/v1/content/manifest');
  const subjects = new Set([...chosenSubjects(user), ...(user.role === 'student' ? [] : Object.keys(versions))]);
  let changed = false;
  for (const subject of subjects) {
    const v = versions[subject];
    if (!v || (kept.get(subject) || 0) >= v) continue;
    const pack = await get(`/v1/content/pack?subject=${encodeURIComponent(subject)}`, { timeout: 60000 });
    if (Platform.OS !== 'web') {
      try {
        const { File } = require('expo-file-system');
        const f = new File(folder(), `${subject}.json`);
        if (f.exists) f.delete();
        f.create();
        await f.write(JSON.stringify(pack));
      } catch {
        // merged for this session anyway
      }
    }
    apply(pack);
    changed = true;
  }
  return changed;
}
