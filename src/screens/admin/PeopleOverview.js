// Admin People, overview: who uses Klass8 at a glance. Totals by kind of
// account, who is active, sign-ups over 30 days, students by class (with how
// many have paid), the largest teacher classes, schools, subjects, levels,
// school systems and languages. From GET /v1/admin/people-stats.
import { T, V } from '../../ui/kit';
import { useL } from '../../i18n';
import { subjectName } from '../../data/subjects';
import { Bars, Card, Empty, Figure, Loading, Row, Section, useAdminLoad } from './kit';

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const dayLabel = (t) => String(new Date(t).getUTCDate());

// A ranked list as horizontal bars: the name, the bar, the count, and an
// optional second figure (how many have paid).
function Ranked({ rows, max, extra, empty }) {
  if (!rows.length) return <Empty icon="bar_chart" text={empty} />;
  const top = Math.max(1, max ?? Math.max(...rows.map((r) => r.n)));
  return (
    <V c="p-space-md gap-space-sm">
      {rows.map((r, i) => (
        <V key={`${r.name}-${i}`} c="gap-1">
          <V c="flex-row items-baseline gap-space-sm">
            <T c="flex-1 font-label-lg text-label-lg text-on-surface" style={{ fontWeight: i === 0 ? '800' : '600' }} numberOfLines={1}>
              {r.label || r.name}
            </T>
            {!!extra && (
              <T c="font-label-sm text-label-sm text-secondary" style={{ fontVariant: ['tabular-nums'] }}>
                {extra(r)}
              </T>
            )}
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '800', fontVariant: ['tabular-nums'], minWidth: 28, textAlign: 'right' }}>
              {r.n}
            </T>
          </V>
          <V c="h-2 rounded-full bg-surface-container overflow-hidden">
            <V c="h-2 rounded-full" style={{ width: `${Math.max(3, (r.n / top) * 100)}%`, backgroundColor: i === 0 ? '#02287b' : '#5b7bc4' }} />
          </V>
        </V>
      ))}
    </V>
  );
}

export default function PeopleOverview() {
  const L = useL();
  const { data: d, error, busy } = useAdminLoad('/v1/admin/people-stats');
  if (busy && !d) return <Loading />;
  if (error || !d) return null;
  const r = d.roles || {};
  const students = r.student || 0;
  const st = d.students;
  const unset = L('Not given', 'Non indiqué');
  const name = (v) => v || unset;
  const LANG = { en: L('English', 'Anglais'), fr: L('French', 'Français') };
  const SYSTEM = { anglophone: L('Anglophone', 'Anglophone'), francophone: L('Francophone', 'Francophone') };
  const joinedSeries = (d.signups || []).map((x) => ({ t: x.t, amount: x.count }));

  return (
    <V c="gap-space-lg">
      {/* everyone */}
      <Card>
        <V c="p-space-md gap-space-md">
          <V c="gap-0.5">
            <T c="font-label-md text-label-md text-on-surface-variant">{L('Accounts on Klass8', 'Comptes sur Klass8')}</T>
            <T c="text-on-surface" style={{ fontSize: 34, lineHeight: 40, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
              {d.total}
            </T>
            <T c="font-body-sm text-body-sm text-outline">
              {`${d.joined.week} ${L('joined this week', 'inscrits cette semaine')}, ${d.joined.month} ${L('in 30 days', 'en 30 jours')}`}
            </T>
          </V>
          <V c="flex-row flex-wrap gap-2">
            <Figure value={`${students}`} label={L('students', 'élèves')} />
            <Figure value={`${r.teacher || 0}`} label={L('teachers', 'enseignants')} />
            <Figure value={`${r.parent || 0}`} label={L('parents', 'parents')} />
            <Figure value={`${r.partner || 0}`} label={`${L('partners', 'partenaires')}${d.specialPartners ? `, ${d.specialPartners} ${L('special', 'spéciaux')}` : ''}`} />
          </V>
        </V>
      </Card>

      {/* activity */}
      <Section title={L('Activity', 'Activité')}>
        <Card>
          <V c="p-space-md gap-space-md">
            <V c="flex-row flex-wrap gap-2">
              <Figure value={`${d.active.day}`} label={L('active today', 'actifs aujourd’hui')} tone="ok" />
              <Figure value={`${d.active.week}`} label={L('active this week', 'actifs cette semaine')} />
              <Figure value={`${d.active.month}`} label={`${L('active in 30 days', 'actifs en 30 jours')} (${pct(d.active.month, d.total)}%)`} />
              <Figure value={`${d.joined.day}`} label={L('joined today', 'inscrits aujourd’hui')} />
            </V>
            <V c="gap-1">
              <T c="font-label-md text-label-md text-on-surface-variant">{L('Sign-ups, last 30 days', 'Inscriptions, 30 derniers jours')}</T>
              <Bars series={joinedSeries} label={dayLabel} height={90} />
            </V>
          </V>
        </Card>
      </Section>

      {/* students and access */}
      <Section title={L('Students and access', 'Élèves et accès')}>
        <Card>
          <V c="p-space-md gap-space-sm">
            <V c="flex-row h-3 rounded-full overflow-hidden bg-surface-container">
              {[
                [st.paid, '#1b7a4f'],
                [st.freeMonth, '#5b7bc4'],
                [st.ended, '#f0a020'],
              ].map(([n, c], i) => (n ? <V key={i} style={{ flex: n, backgroundColor: c }} /> : null))}
            </V>
            <V c="flex-row flex-wrap gap-2">
              <Figure value={`${st.paid}`} label={`${L('paid', 'payés')} (${pct(st.paid, students)}%)`} tone="ok" />
              <Figure value={`${st.freeMonth}`} label={L('in their free month', 'en mois gratuit')} />
              <Figure value={`${st.ended}`} label={L('free month ended, not paid', 'mois gratuit fini, non payé')} tone="warn" />
              <Figure value={`${d.blocked}`} label={L('blocked accounts', 'comptes bloqués')} />
            </V>
          </V>
        </Card>
      </Section>

      {/* classes */}
      <Section title={L('Students by class', 'Élèves par classe')}>
        <Card>
          <Ranked
            rows={d.classes.map((c) => ({ ...c, label: name(c.name) }))}
            extra={(c) => (c.paid ? `${c.paid} ${L('paid', 'payés')}` : '')}
            empty={L('No students yet.', 'Pas encore d’élèves.')}
          />
        </Card>
      </Section>

      <Section title={L('Largest teacher classes', 'Plus grandes classes d’enseignants')}>
        <Card>
          {d.teacherClasses.length ? (
            d.teacherClasses.slice(0, 8).map((c, i) => (
              <Row
                key={c.id}
                first={i === 0}
                icon="groups"
                title={c.name || L('Class', 'Classe')}
                sub={[c.teacher, c.subject && subjectName(c.subject, 'en')].filter(Boolean).join(', ')}
                right={
                  <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '800' }}>
                    {`${c.students}`}
                  </T>
                }
              />
            ))
          ) : (
            <Empty icon="groups" text={L('No teacher has made a class yet.', 'Aucun enseignant n’a encore créé de classe.')} />
          )}
        </Card>
        <T c="font-body-sm text-body-sm text-outline px-1">
          {`${d.classTotals.classes} ${L('classes', 'classes')}, ${d.classTotals.members} ${L('students in them', 'élèves inscrits')}`}
        </T>
      </Section>

      {d.schools.length > 0 && (
        <Section title={L('Schools', 'Établissements')}>
          <Card>
            <Ranked
              rows={d.schools.map((s) => ({ name: s.name, n: s.n, teachers: s.teachers, students: s.students }))}
              extra={(s) => `${s.students} ${L('students', 'élèves')}, ${s.teachers} ${L('teachers', 'ens.')}`}
              empty=""
            />
          </Card>
        </Section>
      )}

      <Section title={L('Most taken subjects', 'Matières les plus suivies')}>
        <Card>
          <Ranked rows={d.subjects.map((s) => ({ name: s.id, label: subjectName(s.id, 'en'), n: s.n }))} empty={L('No subjects chosen yet.', 'Pas encore de matière choisie.')} />
        </Card>
      </Section>

      <Section title={L('Level, system and language', 'Niveau, système et langue')}>
        <Card>
          <Ranked
            rows={[
              ...d.levels.map((x) => ({ ...x, label: `${L('Level', 'Niveau')}: ${name(x.name)}` })),
              ...d.systems.map((x) => ({ ...x, label: `${L('System', 'Système')}: ${SYSTEM[x.name] || name(x.name)}` })),
              ...d.langs.map((x) => ({ ...x, label: `${L('App language', 'Langue')}: ${LANG[x.name] || name(x.name)}` })),
            ]}
            max={d.total}
            empty=""
          />
        </Card>
      </Section>
    </V>
  );
}
