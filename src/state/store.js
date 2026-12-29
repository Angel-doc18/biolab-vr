import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { del, get, loadSession, onPaymentRequired, onSessionLost, patch as apiPatch, post, put, setSession } from '../api/client';
import { adminUseSession } from '../api/adminClient';
import { EMPTY, examSubject, merge, minutesThisWeek, streak, syllabusMastery, touchDay, unitMastery, bestExam } from './progress';
import { units, unitsShown } from '../data/units';
import { lessonIdsFor } from '../data/lessons';
import { OPEN_IDS, chosenSubjects } from '../data/subjects';
import { setVoice } from '../lib/voice';
import { setLocked } from '../lib/access';
import { chargesOn } from '../lib/payments';
import { armReminders, askIfNeeded, cancelAllReminders, newsSince, showNews } from '../lib/reminders';
import { applyKeptContent, syncContent } from '../lib/contentPacks';

const PREFS = 'bs:prefs';
const USER = 'bs:user';
const AVATAR = 'bs:avatar';
const progressKey = (id) => `bs:progress:${id || 'guest'}`;

const Ctx = createContext(null);

async function readJson(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
const writeJson = (key, value) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [prefs, setPrefs] = useState({ lang: 'en', seenWelcome: false, langChosen: false });
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [auth, setAuth] = useState({ status: 'loading', user: null, pro: false });
  const [progress, setProgress] = useState(EMPTY);
  const [quota, setQuota] = useState(null);
  const [unread, setUnread] = useState(0);
  // bumped when lessons from the lesson engine are merged, so screens redraw
  const [contentVersion, setContentVersion] = useState(0);
  const [avatar, setAvatarUri] = useState(null);
  const loadedFor = useRef(null);
  const syncTimer = useRef(null);

  // Forgets the sign-in on this phone when the server refuses it (the account
  // was removed, or the app now talks to a different server), so the old
  // profile is never shown again.
  // A blocked account is told why on the sign-in page.
  const dropSession = (e) => {
    setSession(null).catch(() => {});
    AsyncStorage.multiRemove([USER, AVATAR]).catch(() => {});
    const blocked = e?.code === 'account_blocked';
    setAuth({ status: 'guest', user: null, pro: false, reason: blocked ? 'blocked' : undefined, notice: blocked ? e.message : null });
    setAvatarUri(null);
  };

  // ---------- boot ----------
  useEffect(() => {
    (async () => {
      const p = await readJson(PREFS, null);
      if (p) setPrefs((x) => ({ ...x, ...p }));
      const cached = await readJson(USER, null);
      // Read after the profile, so a sign-in dropped in the meantime is not restored.
      const session = await loadSession();
      if (session && cached?.user) {
        setAuth({ status: 'authed', user: cached.user, pro: Boolean(cached.pro) });
        await loadProgress(cached.user.id);
        refreshMe().catch((e) => {
          if (e?.status === 401) dropSession(e);
        });
      } else {
        setAuth({ status: 'guest', user: null, pro: false });
      }
      setReady(true);
    })();
    return onSessionLost(dropSession);
  }, []);

  async function loadProgress(userId) {
    const local = await readJson(progressKey(userId), EMPTY);
    loadedFor.current = userId;
    setProgress({ ...EMPTY, ...local });
  }

  useEffect(() => setVoice(prefs.voice), [prefs.voice]);

  const savePrefs = useCallback((patch) => {
    setPrefs((x) => {
      const next = { ...x, ...patch };
      writeJson(PREFS, next);
      return next;
    });
  }, []);

  const applyUser = useCallback(async (user, pro) => {
    setAuth({ status: 'authed', user, pro: Boolean(pro) });
    await writeJson(USER, { user, pro: Boolean(pro) });
    if (user?.lang) savePrefs({ lang: user.lang });
  }, [savePrefs]);

  const refreshMe = useCallback(async () => {
    const r = await get('/v1/me');
    await applyUser(r.user, r.pro);
    return r;
  }, [applyUser]);

  // Whether the account is paid follows the server while the app stays open:
  // checked again when the app comes back to the screen, every 5 minutes, and
  // at once when the server answers that the charges are due.
  const authed = auth.status === 'authed';
  useEffect(() => {
    if (!authed) return undefined;
    let last = 0;
    const check = () => {
      if (Date.now() - last < 30_000) return;
      last = Date.now();
      refreshMe().catch(() => {});
    };
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    const timer = setInterval(() => AppState.currentState === 'active' && check(), 5 * 60_000);
    const off = onPaymentRequired(() => {
      last = 0;
      check();
    });
    return () => {
      sub.remove();
      clearInterval(timer);
      off();
    };
  }, [authed, refreshMe]);

  // Pulls the server copy once per sign-in and merges it with offline work.
  const pullProgress = useCallback(async (user) => {
    if (user.role !== 'student') return;
    try {
      const r = await get('/v1/me/progress');
      if (r.data) {
        setProgress((local) => {
          const merged = merge(local, r.data);
          writeJson(progressKey(user.id), merged);
          return merged;
        });
      }
    } catch {
      // offline: keep local copy
    }
  }, []);

  // ---------- auth ----------
  const startSession = useCallback(async (r) => {
    await setSession(r);
    await loadProgress(r.user.id);
    await applyUser(r.user, r.pro);
    pullProgress(r.user);
  }, [applyUser, pullProgress]);

  const register = useCallback(async (body) => {
    const r = await post('/v1/auth/register', { ...body, lang: prefs.lang }, { auth: false });
    await startSession(r);
    return r;
  }, [prefs.lang, startSession]);

  const login = useCallback(async (identifier, password) => {
    const r = await post('/v1/auth/login', { identifier, password }, { auth: false });
    // An admin account signs in on the same page: its session is the admin
    // console's own (api/adminClient), never a user's.
    if (r.kind === 'admin') {
      await adminUseSession(r);
      return r;
    }
    await startSession(r);
    return r;
  }, [startSession]);

  const logout = useCallback(async () => {
    const session = await loadSession();
    try {
      if (session?.refreshToken) await post('/v1/auth/logout', { refreshToken: session.refreshToken }, { auth: false });
    } catch {
      // the local session is cleared regardless
    }
    await setSession(null);
    await AsyncStorage.multiRemove([USER, AVATAR]).catch(() => {});
    cancelAllReminders().catch(() => {});
    setAuth({ status: 'guest', user: null, pro: false, reason: 'logout' });
    setAvatarUri(null);
    setQuota(null);
    setUnread(0);
  }, []);

  const updateMe = useCallback(async (fields) => {
    const r = await apiPatch('/v1/me', fields);
    await applyUser(r.user, r.pro);
    return r;
  }, [applyUser]);

  // ---------- progress ----------
  const user = auth.user;

  // ---------- profile picture ----------
  // Kept on this phone as a data URI and fetched again only when it changes
  // (the server's avatarAt).
  useEffect(() => {
    let live = true;
    (async () => {
      if (!user) return setAvatarUri(null);
      const cached = await readJson(AVATAR, null);
      if (!user.avatarAt) {
        if (cached) AsyncStorage.removeItem(AVATAR).catch(() => {});
        if (live) setAvatarUri(null);
        return;
      }
      if (cached?.userId === user.id && cached.at === user.avatarAt) {
        if (live) setAvatarUri(cached.uri);
        return;
      }
      try {
        const r = await get('/v1/me/avatar');
        const uri = `data:${r.mediaType};base64,${r.base64}`;
        writeJson(AVATAR, { userId: user.id, at: r.at, uri });
        if (live) setAvatarUri(uri);
      } catch {
        if (live) setAvatarUri(cached?.userId === user.id ? cached.uri : null);
      }
    })();
    return () => {
      live = false;
    };
  }, [user]);

  const saveAvatar = useCallback(
    async (photo) => {
      const r = await put('/v1/me/avatar', { base64: photo.base64, mediaType: photo.mediaType });
      const uri = `data:${photo.mediaType};base64,${photo.base64}`;
      await writeJson(AVATAR, { userId: r.user.id, at: r.user.avatarAt, uri });
      setAvatarUri(uri);
      await applyUser(r.user, auth.pro);
    },
    [applyUser, auth.pro]
  );
  const removeAvatar = useCallback(async () => {
    const r = await del('/v1/me/avatar');
    await AsyncStorage.removeItem(AVATAR).catch(() => {});
    setAvatarUri(null);
    await applyUser(r.user, auth.pro);
  }, [applyUser, auth.pro]);

  // The sciences this student takes, and the one the tabs are showing now.
  const subjects = useMemo(() => chosenSubjects(user), [user]);
  const subject = subjects.includes(prefs.subject) ? prefs.subject : subjects[0];
  const setSubject = useCallback((id) => OPEN_IDS.includes(id) && savePrefs({ subject: id }), [savePrefs]);

  const stats = useMemo(() => {
    const unitPct = Object.fromEntries(units.map((u) => [u.id, unitMastery(progress, u, lessonIdsFor(u.id))]));
    const bySubject = Object.fromEntries(
      OPEN_IDS.map((id) => [
        id,
        {
          // Mastery of the topics the student sees: their class's.
          mastery: syllabusMastery(progress, unitsShown(id, user?.className), lessonIdsFor),
          bestMock: bestExam(progress, 'p1', id),
          mocksDone: progress.exams.filter((e) => examSubject(e) === id).length,
        },
      ])
    );
    const taken = subjects.map((id) => bySubject[id].mastery);
    return {
      mastery: bySubject[subject].mastery,
      overall: Math.round(taken.reduce((a, b) => a + b, 0) / taken.length),
      bySubject,
      unitPct,
      streak: streak(progress.days),
      minutesWeek: minutesThisWeek(progress.minutes),
      labsDone: Object.keys(progress.labs).length,
      mocksDone: progress.exams.length,
      bestMock: bySubject[subject].bestMock,
      lastActive: progress.days.length ? Date.now() : null,
    };
  }, [progress, subjects, subject, user?.className]);

  // Lessons written by Klass8 after this app version (lib/contentPacks): the
  // packs kept on the phone at once, then newer ones from the server.
  useEffect(() => {
    applyKeptContent()
      .then((n) => n && setContentVersion((v) => v + 1))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!authed || !user?.onboarded) return undefined;
    const t = setTimeout(() => {
      syncContent(user)
        .then((changed) => changed && setContentVersion((v) => v + 1))
        .catch(() => {});
    }, 6000);
    return () => clearTimeout(t);
  }, [authed, user?.id, user?.onboarded, user?.subjects?.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  // The phone's own reminders (lib/reminders), always on: planned once setup
  // is done, and again each time the app is left, so they follow what was
  // done today. While the phone blocks notifications, the app asks again (at
  // most once a day) when it is opened. Nothing on the web.
  const plan = useRef(null);
  plan.current = user ? { user, days: progress.days, streak: stats.streak, lang: prefs.lang } : null;
  const onboarded = Boolean(user?.onboarded);
  useEffect(() => {
    if (!authed || !onboarded) return undefined;
    const askAndPlan = () => askIfNeeded().then(() => plan.current && armReminders(plan.current));
    const t = setTimeout(askAndPlan, 4000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' && plan.current) armReminders(plan.current);
      else if (s === 'active') askAndPlan();
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [authed, onboarded, user?.id, user?.reminderTime, user?.examYear, user?.className, prefs.lang]);

  useEffect(() => {
    if (!user || loadedFor.current !== user.id) return;
    writeJson(progressKey(user.id), progress);
    if (user.role !== 'student' || prefs.autoSync === false) return;
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      const lastDay = progress.days[progress.days.length - 1];
      put('/v1/me/progress', {
        // Drawings stay on the device; the server only needs the study record.
        data: { ...progress, workbook: progress.workbook.map(({ drawing, ...w }) => w) },
        stats: {
          mastery: stats.overall,
          xp: progress.xp,
          streak: stats.streak,
          labsDone: stats.labsDone,
          mocksDone: stats.mocksDone,
          bestMock: bestExam(progress, 'p1'),
          minutesWeek: stats.minutesWeek,
          lastActive: lastDay ? new Date(`${lastDay}T12:00:00`).getTime() : null,
          unitMastery: stats.unitPct,
          subjects: Object.fromEntries(subjects.map((id) => [id, stats.bySubject[id]])),
        },
      }).catch(() => {});
    }, 3000);
  }, [progress, user, stats, subjects, prefs.autoSync]);

  const actions = useMemo(
    () => ({
      answer: (unitId, qi, ok, pick) =>
        setProgress((p) => {
          const q = p.quiz[unitId] || { answers: {}, best: null, attempts: 0 };
          const k = `${unitId}:${qi}`;
          const earn = ok && !p.xpAwarded[k];
          return touchDay({
            ...p,
            quiz: { ...p.quiz, [unitId]: { ...q, answers: { ...q.answers, [qi]: { ok, pick } } } },
            xpAwarded: earn ? { ...p.xpAwarded, [k]: true } : p.xpAwarded,
            xp: p.xp + (earn ? 10 : 0),
          });
        }),
      finishQuiz: (unitId, total) =>
        setProgress((p) => {
          const q = p.quiz[unitId] || { answers: {}, best: null, attempts: 0 };
          const correct = Object.values(q.answers).filter((a) => a.ok).length;
          const pct = Math.round((correct / total) * 100);
          return touchDay({
            ...p,
            quiz: { ...p.quiz, [unitId]: { answers: {}, attempts: q.attempts + 1, best: q.best == null ? pct : Math.max(q.best, pct) } },
          });
        }),
      resetQuiz: (unitId) =>
        setProgress((p) => (p.quiz[unitId] ? { ...p, quiz: { ...p.quiz, [unitId]: { ...p.quiz[unitId], answers: {} } } } : p)),
      completeLesson: (lessonId, minutes = 0) =>
        setProgress((p) => {
          const first = !p.lessons[lessonId];
          return touchDay({ ...p, lessons: first ? { ...p.lessons, [lessonId]: Date.now() } : p.lessons, xp: p.xp + (first ? 15 : 0) }, minutes);
        }),
      addMinutes: (m) => setProgress((p) => touchDay(p, m)),
      toggleBookmark: (lessonId) =>
        setProgress((p) => {
          const bookmarks = { ...(p.bookmarks || {}) };
          if (bookmarks[lessonId]) delete bookmarks[lessonId];
          else bookmarks[lessonId] = Date.now();
          return { ...p, bookmarks };
        }),
      viewModel: (modelId) => setProgress((p) => (p.models[modelId] ? p : touchDay({ ...p, models: { ...p.models, [modelId]: Date.now() }, xp: p.xp + 5 }))),
      recordLab: (labId, entry) =>
        setProgress((p) => {
          const first = !p.labs[labId];
          const id = `${labId}-${Date.now()}`;
          return touchDay(
            {
              ...p,
              labs: { ...p.labs, [labId]: { at: Date.now(), result: entry.result || null } },
              workbook: [...p.workbook, { id, labId, ...entry, at: Date.now() }].slice(-200),
              xp: p.xp + (first ? 40 : 10),
            },
            entry.minutes || 0
          );
        }),
      updateWorkbook: (id, patch) =>
        setProgress((p) => ({ ...p, workbook: p.workbook.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
      recordExam: (exam) =>
        setProgress((p) => {
          const id = `${exam.kind}-${Date.now()}`;
          return touchDay(
            { ...p, exams: [...p.exams, { ...exam, id, at: exam.at || Date.now() }].slice(-100), xp: p.xp + Math.round((exam.pct || 0) / 2) },
            Math.round((exam.secs || 0) / 60)
          );
        }),
    }),
    []
  );

  // ---------- AI quota and notifications ----------
  const refreshQuota = useCallback(async () => {
    try {
      const q = await get('/v1/ai/quota');
      setQuota(q);
      return q;
    } catch {
      return null;
    }
  }, []);

  const refreshUnread = useCallback(async () => {
    try {
      const r = await get('/v1/notifications');
      setUnread(r.items.filter((n) => !n.read).length);
      showNews(r.items, prefsRef.current?.lang).catch(() => {});
      return r.items;
    } catch {
      return null;
    }
  }, []);

  // News from Klass8 reaches the phone at once: asked for each time the app
  // comes to the front, and every two minutes while it is open (only what is
  // new, so it costs almost no data).
  useEffect(() => {
    if (auth.status !== 'authed') return undefined;
    let last = Date.now();
    const look = async () => {
      if (AppState.currentState !== 'active' || Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const r = await get(`/v1/notifications?since=${await newsSince()}`);
        if (r.unread != null) setUnread(r.unread);
        await showNews(r.items, prefsRef.current?.lang);
      } catch {
        // offline: next time
      }
    };
    const every = setInterval(look, 120_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => {
      clearInterval(every);
      sub.remove();
    };
  }, [auth.status, auth.user?.id]);

  useEffect(() => {
    if (auth.status === 'authed') {
      refreshUnread();
      refreshQuota();
    }
  }, [auth.status, refreshUnread, refreshQuota]);

  // A student whose free month ended without payment: lessons stay open,
  // the tutor, quizzes, scores and solutions open the upgrade popup (lib/access).
  useEffect(() => {
    setLocked(auth.status === 'authed' && auth.user?.role === 'student' && chargesOn(auth.user) && !auth.pro);
  }, [auth.status, auth.user, auth.pro]);

  const value = useMemo(
    () => ({
      ready,
      prefs,
      savePrefs,
      auth,
      user,
      // The server decides: everyone while the paywall is off, then pass holders.
      pro: auth.pro,
      subjects,
      subject,
      setSubject,
      applyUser,
      avatar,
      saveAvatar,
      removeAvatar,
      register,
      login,
      logout,
      updateMe,
      refreshMe,
      startSession,
      progress,
      stats,
      quota,
      setQuota,
      refreshQuota,
      unread,
      setUnread,
      refreshUnread,
      contentVersion,
      ...actions,
    }),
    [contentVersion, ready, prefs, savePrefs, auth, user, subjects, subject, setSubject, applyUser, avatar, saveAvatar, removeAvatar, register, login, logout, updateMe, refreshMe, startSession, progress, stats, quota, refreshQuota, unread, refreshUnread, actions]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useApp = () => useContext(Ctx);
