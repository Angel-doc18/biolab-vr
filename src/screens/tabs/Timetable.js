// A parent sets a linked child's study timetable: for each study time, the
// subject, the days, the start time, how long, and how many multiple choice
// and written questions. The child is reminded when it starts; the parent is
// told if it has not started 15 minutes in, and gets the report after.
import { useEffect, useState } from 'react';
import { Ic, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, Spinner, StackHeader, useToast } from '../../ui/chrome';
import { get, put } from '../../api/client';
import { useL, useLang } from '../../i18n';
import { subjectName } from '../../data/subjects';
import { DAY_NAMES, daysLabel } from '../../lib/studySession';

const DURATIONS = [20, 30, 45, 60, 90];
const MCQ = [0, 5, 10, 20];
const WRITTEN = [0, 1, 2, 3];
const shiftTime = (hhmm, by) => {
  const [h, m] = hhmm.split(':').map(Number);
  const t = (((h * 60 + m + by) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

function Chip({ on, label, onPress }) {
  return (
    <P c={`px-3 py-2 rounded-full border ${on ? 'bg-primary-container border-primary-container' : 'border-outline-variant bg-surface-container-lowest'}`} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <T c={`font-label-md text-label-md ${on ? 'text-on-primary' : 'text-on-surface'}`}>{label}</T>
    </P>
  );
}

function Row({ title, children }) {
  return (
    <V c="gap-1.5">
      <T c="font-label-md text-label-md text-on-surface-variant">{title}</T>
      <V c="flex-row flex-wrap gap-1.5">{children}</V>
    </V>
  );
}

export default function Timetable({ route, navigation }) {
  const L = useL();
  const lang = useLang();
  const { studentId, name, subjects = [] } = route.params || {};
  const [slots, setSlots] = useState(null);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [toast, showToast] = useToast();
  const first = String(name || '').split(' ')[0];

  useEffect(() => {
    get(`/v1/parent/children/${studentId}/timetable`)
      .then((r) => setSlots(r.slots))
      .catch((e) => (setError(e), setSlots([])));
  }, [studentId]);

  const change = (i, patch) => setSlots((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const add = () => {
    const next = { key: Date.now(), subject: subjects[0] || 'maths', days: [1, 2, 3, 4, 5], start: '18:00', minutes: 45, mcq: 10, written: 1 };
    setSlots((list) => [...list, next]);
    setOpen(slots.length);
  };
  const remove = (i) => {
    setSlots((list) => list.filter((_, k) => k !== i));
    setOpen(null);
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await put(`/v1/parent/children/${studentId}/timetable`, { slots: slots.map(({ key, ...s }) => s) });
      setSlots(r.slots);
      setOpen(null);
      showToast(L(`Saved. ${first} is reminded at each study time.`, `Enregistré. ${first} est prévenu(e) à chaque heure d’étude.`));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<StackHeader title={L('Study timetable', 'Emploi du temps d’étude')} subtitle={name} />}>
      {toast}
      <V c="pt-space-md pb-space-xl gap-space-md">
        <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
          {L(
            `Choose when ${first} studies and how many questions to answer. ${first} is reminded when a study time starts, you get a message if it has not started 15 minutes in, and the report when it is done.`,
            `Choisissez quand ${first} étudie et combien de questions répondre. ${first} est prévenu(e) au début de chaque heure d’étude, vous recevez un message si elle n’a pas commencé 15 minutes après, puis le rapport.`
          )}
        </T>
        {!slots ? (
          <Spinner />
        ) : (
          slots.map((s, i) => (
            <V key={s.id || s.key} c="rounded-2xl border border-surface-container bg-surface-container-lowest overflow-hidden">
              <P c="p-space-md flex-row items-center gap-space-sm" onPress={() => setOpen(open === i ? null : i)} accessibilityRole="button">
                <V c="flex-1 gap-0.5">
                  <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                    {subjectName(s.subject, lang)}, {s.start}
                  </T>
                  <T c="font-body-sm text-body-sm text-on-surface-variant">
                    {daysLabel(s.days, L)}, {s.minutes} min, {[s.mcq ? `${s.mcq} ${L('multiple choice', 'QCM')}` : null, s.written ? `${s.written} ${L('written', 'rédigées')}` : null].filter(Boolean).join(L(' and ', ' et '))}
                  </T>
                </V>
                <Ic n={open === i ? 'expand_less' : 'expand_more'} s={22} c="outline" />
              </P>
              {open === i && (
                <V c="px-space-md pb-space-md gap-space-md border-t border-surface-container pt-space-md">
                  <Row title={L('Subject', 'Matière')}>
                    {(subjects.length ? subjects : [s.subject]).map((id) => (
                      <Chip key={id} on={s.subject === id} label={subjectName(id, lang)} onPress={() => change(i, { subject: id })} />
                    ))}
                  </Row>
                  <Row title={L('Days', 'Jours')}>
                    {DAY_NAMES(L).map((d, k) => {
                      const day = k + 1;
                      const on = s.days.includes(day);
                      return <Chip key={d} on={on} label={d} onPress={() => change(i, { days: on ? s.days.filter((x) => x !== day) : [...s.days, day].sort() })} />;
                    })}
                  </Row>
                  <Row title={L('Starts at', 'Commence à')}>
                    <Chip label="−" onPress={() => change(i, { start: shiftTime(s.start, -15) })} />
                    <V c="px-4 justify-center">
                      <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
                        {s.start}
                      </T>
                    </V>
                    <Chip label="+" onPress={() => change(i, { start: shiftTime(s.start, 15) })} />
                  </Row>
                  <Row title={L('How long', 'Durée')}>
                    {DURATIONS.map((m) => (
                      <Chip key={m} on={s.minutes === m} label={`${m} min`} onPress={() => change(i, { minutes: m })} />
                    ))}
                  </Row>
                  <Row title={L('Multiple choice questions', 'Questions à choix multiple')}>
                    {MCQ.map((n) => (
                      <Chip key={n} on={s.mcq === n} label={String(n)} onPress={() => change(i, { mcq: n })} />
                    ))}
                  </Row>
                  <Row title={L('Written questions', 'Questions rédigées')}>
                    {WRITTEN.map((n) => (
                      <Chip key={n} on={s.written === n} label={String(n)} onPress={() => change(i, { written: n })} />
                    ))}
                  </Row>
                  <P c="self-start py-1" onPress={() => remove(i)} hitSlop={8}>
                    <T c="font-label-md text-label-md text-error">{L('Remove this study time', 'Retirer cette heure d’étude')}</T>
                  </P>
                </V>
              )}
            </V>
          ))
        )}
        {!!slots && <Cta variant="soft" icon="add" label={L('Add a study time', 'Ajouter une heure d’étude')} onPress={add} />}
        <ErrorNote error={error} />
        {!!slots && <Cta variant="dark" icon={null} label={L('Save the timetable', 'Enregistrer l’emploi du temps')} loading={busy} onPress={save} />}
      </V>
    </Screen>
  );
}
