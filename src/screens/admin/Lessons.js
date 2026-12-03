// The lesson engine in the console: lessons waiting for approval (read the
// whole lesson, then approve or send it back), the official programmes that
// become new lessons (francophone classes, technical streams, new subjects),
// the official sites watched each week, and the switch.
import { useState } from 'react';
import { Modal, ScrollView } from 'react-native';
import { Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { useL } from '../../i18n';
import { currentAdmin, del, get, post, put } from '../../api/adminClient';
import { pickStudyDocuments } from '../../lib/studyFiles';
import { SUBJECTS, subjectName } from '../../data/subjects';
import { Card, Loading, Pill, Row, Section, date, useAdminLoad } from './kit';

const num = (n) => Number(n || 0).toLocaleString('en-GB');
const FIELD = 'px-space-sm py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body-md text-body-md text-on-surface';
const plain = (s) => String(s || '').replace(/\*\*/g, '').replace(/\*([^*]+)\*/g, '$1');

function Chip({ on, label, onPress }) {
  return (
    <P c={`px-3 py-1.5 rounded-full border ${on ? 'bg-primary-container border-primary-container' : 'border-outline-variant bg-surface-container-lowest'}`} onPress={onPress}>
      <T c={`font-label-md text-label-md ${on ? 'text-on-primary' : 'text-on-surface'}`}>{label}</T>
    </P>
  );
}

// The whole lesson, as students will read it, to approve or send back.
function DraftView({ d, L, owner, busy, onDecide, onClose }) {
  const l = d.body;
  return (
    <V c="flex-1 bg-surface">
      <V c="flex-row items-center gap-space-sm px-space-md pt-space-lg pb-space-sm border-b border-surface-container">
        <T c="flex-1 font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }} numberOfLines={1}>
          {l.title}
        </T>
        <P onPress={onClose} hitSlop={10}>
          <Ic n="close" s={24} c="on-surface" />
        </P>
      </V>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
        <T c="font-label-md text-label-md text-on-surface-variant">{[subjectName(d.subject, 'en'), d.class_name, d.kind === 'expand' ? L('fuller version of an app lesson', 'version complète d’une leçon') : L('new lesson', 'nouvelle leçon'), d.target?.unit_title].filter(Boolean).join(', ')}</T>
        {!!d.target?.objective && <T c="font-body-sm text-body-sm text-on-surface-variant">{`${L('Programme objective', 'Objectif du programme')}: ${d.target.objective}`}</T>}
        {!!d.check_notes && (
          <V c="p-space-sm rounded-lg" style={{ backgroundColor: '#fff3d6' }}>
            <T c="font-body-sm text-body-sm text-on-surface">{`${L('Examiner’s notes', 'Notes de l’examinateur')}: ${d.check_notes}`}</T>
          </V>
        )}
        {l.body.map((p, i) => (
          <T key={i} c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 22 }}>
            {plain(p)}
          </T>
        ))}
        {(l.examples || []).map((e, i) => (
          <V key={i} c="p-space-sm rounded-lg bg-surface-container-low gap-1">
            <T c="font-label-md text-label-md text-on-surface" style={{ fontWeight: '700' }}>{`${L('Worked example', 'Exemple')}: ${plain(e.q)}`}</T>
            {e.steps.map((s, k) => (
              <T key={k} c="font-body-sm text-body-sm text-on-surface">{`${k + 1}. ${plain(s)}`}</T>
            ))}
          </V>
        ))}
        {!!l.tip && <T c="font-body-sm text-body-sm text-on-surface">{`${L('Tip', 'Conseil')}: ${plain(l.tip)}`}</T>}
        {(l.terms || []).map(([t, m]) => (
          <T key={t} c="font-body-sm text-body-sm text-on-surface">{`${t}: ${m}`}</T>
        ))}
        {[l.check, ...(l.quiz || [])].filter(Boolean).map((q, i) => (
          <V key={i} c="gap-0.5">
            <T c="font-body-sm text-body-sm text-on-surface" style={{ fontWeight: '700' }}>{q.q}</T>
            <T c="font-body-sm text-body-sm text-secondary">{`${L('Answer', 'Réponse')}: ${q.a[0]}`}</T>
            <T c="font-body-sm text-body-sm text-on-surface-variant">{`${L('Other options', 'Autres options')}: ${q.a.slice(1).join(', ')}`}</T>
          </V>
        ))}
        {owner && (
          <V c="flex-row gap-space-xs pt-space-sm">
            <V c="flex-1">
              <Cta variant="dark" icon={null} h="h-11" label={L('Approve', 'Approuver')} loading={busy === 'approve'} onPress={() => onDecide('approve')} />
            </V>
            <V c="flex-1">
              <Cta variant="soft" icon={null} h="h-11" label={L('Write it again', 'À réécrire')} loading={busy === 'reject'} onPress={() => onDecide('reject')} />
            </V>
          </V>
        )}
      </ScrollView>
    </V>
  );
}

export default function AdminLessons() {
  const L = useL();
  const owner = Boolean(currentAdmin()?.can?.owner);
  const { data: d, error, busy: loading, setData, reload } = useAdminLoad('/v1/admin/lessons');
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [open, setOpen] = useState(null);
  const [prog, setProg] = useState(null); // { subject, className, lang }
  const [src, setSrc] = useState({ url: '', label: '' });
  const [toast, showToast] = useToast();
  const act = async (what, fn, done) => {
    setBusy(what);
    setErr(null);
    try {
      const r = await fn();
      if (r?.drafts) setData(() => r);
      else await reload();
      if (done) showToast(done);
      return r;
    } catch (e) {
      setErr(e);
      return null;
    } finally {
      setBusy(null);
    }
  };
  if (!d) {
    return (
      <Screen header={<StackHeader title={L('Lesson engine', 'Moteur de leçons')} avatar={false} />}>
        <V c="pt-space-md">{error ? <ErrorNote error={error} /> : loading ? <Loading /> : null}</V>
      </Screen>
    );
  }
  const count = (kind, status) => d.targets.filter((t) => (!kind || t.kind === kind) && (!status || t.status === status)).reduce((a, t) => a + t.n, 0);
  const upload = () =>
    act(
      'prog',
      async () => {
        const [f] = await pickStudyDocuments();
        if (!f) return null;
        return post('/v1/admin/lessons/programmes', { ...prog, name: f.name, mime: f.mime, base64: f.base64 }, { timeout: 175000 });
      },
      L('Programme read: its lessons are on the list for the next nights.', 'Programme lu : ses leçons sont sur la liste des prochaines nuits.')
    );

  return (
    <V c="flex-1">
      <Screen keyboard header={<StackHeader title={L('Lesson engine', 'Moteur de leçons')} subtitle={d.on ? L('On, one lesson every 15 minutes at night', 'Actif, une leçon toutes les 15 minutes la nuit') : L('Off', 'Arrêté')} avatar={false} />}>
        {toast}
        <V c="gap-space-lg pt-space-md pb-space-xl">
          <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
            {L(
              'At night, with the free AI keys, it writes fuller versions of the app’s lessons and new lessons from the official programmes you upload. A second, examiner pass checks each one; students see a lesson only after you approve it here, then it reaches their phones with no app update.',
              'La nuit, avec les clés IA gratuites, il écrit des versions complètes des leçons et de nouvelles leçons à partir des programmes officiels que vous envoyez. Une seconde passe d’examinateur vérifie chacune ; les élèves ne voient une leçon qu’après votre approbation ici, puis elle arrive sur leur téléphone sans mise à jour.'
            )}
          </T>
          <ErrorNote error={err} />
          <Card c="p-space-md gap-space-xs">
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '800' }}>{`${num(count(null, 'done'))} ${L('lessons approved', 'leçons approuvées')}, ${num((d.drafted.checked || 0) + (d.drafted.flagged || 0))} ${L('waiting for you', 'en attente')}`}</T>
            <T c="font-body-sm text-body-sm text-on-surface-variant">{`${num(count('expand', 'todo'))} ${L('app lessons still to complete', 'leçons de l’application à compléter')} (${L('of', 'sur')} ${num(d.lessonsInApp)}), ${num(count('new', 'todo'))} ${L('new lessons to write from programmes', 'nouvelles leçons à écrire depuis les programmes')}`}</T>
            {owner && (
              <V c="flex-row gap-space-xs pt-space-xs">
                <V c="flex-1">
                  <Cta variant={d.on ? 'soft' : 'dark'} icon={null} h="h-10" label={d.on ? L('Turn off', 'Arrêter') : L('Turn on', 'Activer')} loading={busy === 'switch'} onPress={() => act('switch', () => put('/v1/admin/lessons', { on: !d.on }))} />
                </V>
                <V c="flex-1">
                  <Cta variant="soft" icon={null} h="h-10" label={L('Write one now', 'En écrire une')} loading={busy === 'run'} onPress={() => act('run', () => post('/v1/admin/lessons/run', {}, { timeout: 175000 }), L('Written. It is in the list below.', 'Écrite. Elle est dans la liste ci-dessous.'))} />
                </V>
              </V>
            )}
          </Card>

          <Section title={L('Waiting for your approval', 'En attente de votre approbation')}>
            <Card>
              {d.drafts.length ? (
                d.drafts.map((x, i) => (
                  <Row
                    key={x.id}
                    first={i === 0}
                    icon={x.status === 'flagged' ? 'report' : 'menu_book'}
                    danger={x.status === 'flagged'}
                    title={x.title || L('Lesson', 'Leçon')}
                    sub={[subjectName(x.subject, 'en'), x.class_name, x.kind === 'expand' ? L('fuller version', 'version complète') : L('new', 'nouvelle'), x.status === 'flagged' ? L('examiner has notes', 'notes de l’examinateur') : null].filter(Boolean).join(', ')}
                    onPress={() => act(`open-${x.id}`, async () => setOpen((await get(`/v1/admin/lessons/drafts/${x.id}`)).draft))}
                  />
                ))
              ) : (
                <Row first icon="done_all" title={L('Nothing waiting', 'Rien en attente')} sub={L('New lessons are written each night.', 'De nouvelles leçons sont écrites chaque nuit.')} />
              )}
            </Card>
          </Section>

          <Section title={L('Official programmes', 'Programmes officiels')}>
            <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
              {L('Upload the official programme of a class and subject (PDF with text, or Word). Each of its objectives becomes a lesson to write: francophone classes, technical streams and new subjects start here.', 'Envoyez le programme officiel d’une classe et d’une matière (PDF avec texte, ou Word). Chaque objectif devient une leçon à écrire : les classes francophones, les filières techniques et les nouvelles matières commencent ici.')}
            </T>
            {owner &&
              (prog ? (
                <Card c="p-space-md gap-space-sm">
                  <T c="font-label-md text-label-md text-on-surface-variant">{L('Subject', 'Matière')}</T>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {SUBJECTS.map((s) => (
                      <Chip key={s.id} on={prog.subject === s.id} label={s.en} onPress={() => setProg((p) => ({ ...p, subject: s.id }))} />
                    ))}
                  </ScrollView>
                  <Input c={FIELD} value={prog.className} onChangeText={(t) => setProg((p) => ({ ...p, className: t }))} placeholder={L('Class, for example Form 3, 3e or Tle', 'Classe, par exemple Form 3, 3e ou Tle')} />
                  <V c="flex-row gap-1.5">
                    <Chip on={prog.lang === 'en'} label="English" onPress={() => setProg((p) => ({ ...p, lang: 'en' }))} />
                    <Chip on={prog.lang === 'fr'} label="Français" onPress={() => setProg((p) => ({ ...p, lang: 'fr' }))} />
                  </V>
                  <Cta variant="dark" icon={null} lead="upload_file" h="h-11" label={L('Choose the programme file', 'Choisir le fichier du programme')} loading={busy === 'prog'} disabled={!prog.subject || !prog.className.trim()} onPress={upload} />
                  <Cta variant="soft" icon={null} h="h-10" label={L('Cancel', 'Annuler')} onPress={() => setProg(null)} />
                </Card>
              ) : (
                <Cta variant="soft" icon={null} lead="add" h="h-11" label={L('Add a programme', 'Ajouter un programme')} onPress={() => setProg({ subject: null, className: '', lang: 'en' })} />
              ))}
            {d.programmes.length > 0 && (
              <Card>
                {d.programmes.map((p, i) => (
                  <Row key={p.id} first={i === 0} icon="description" title={p.name} sub={[subjectName(p.subject, 'en'), p.class_name, p.lang === 'fr' ? 'Français' : 'English', `${p.targets} ${L('lessons', 'leçons')}`, date(p.created_at)].join(', ')} />
                ))}
              </Card>
            )}
          </Section>

          <Section title={L('Official sites, checked each week', 'Sites officiels, vérifiés chaque semaine')}>
            <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
              {L('Pages of MINESEC, the GCE Board, the Office du Bac and other official bodies. Each Sunday night Klass8 looks at them and tells you what changed (syllabus, exam dates, rules).', 'Pages du MINESEC, du GCE Board, de l’Office du Bac et d’autres organismes officiels. Chaque dimanche soir Klass8 les consulte et vous dit ce qui a changé (programmes, dates d’examen, règles).')}
            </T>
            {d.sources.length > 0 && (
              <Card>
                {d.sources.map((s, i) => (
                  <Row
                    key={s.id}
                    first={i === 0}
                    icon="public"
                    title={s.label || s.url}
                    sub={s.error ? `${L('Could not open', 'Inaccessible')}: ${s.error}` : s.summary ? `${L('Changed', 'Modifiée')} ${date(s.last_changed)}: ${s.summary.split('\n')[0]}` : s.last_checked ? `${L('Checked', 'Vérifiée')} ${date(s.last_checked)}` : L('Checked next Sunday', 'Vérifiée dimanche prochain')}
                    right={owner ? <P onPress={() => act(`rm-${s.id}`, () => del(`/v1/admin/lessons/sources/${s.id}`))} hitSlop={8}><Ic n="close" s={20} c="outline" /></P> : null}
                  />
                ))}
              </Card>
            )}
            {owner && (
              <Card c="p-space-md gap-space-xs">
                <Input c={FIELD} value={src.url} onChangeText={(t) => setSrc((x) => ({ ...x, url: t.trim() }))} placeholder="https://..." autoCapitalize="none" />
                <Input c={FIELD} value={src.label} onChangeText={(t) => setSrc((x) => ({ ...x, label: t }))} placeholder={L('What it is (for example MINESEC programmes)', 'Ce que c’est (par exemple programmes MINESEC)')} />
                <V c="flex-row gap-space-xs">
                  <V c="flex-1">
                    <Cta variant="dark" icon={null} h="h-10" label={L('Add the site', 'Ajouter le site')} loading={busy === 'src'} disabled={!/^https?:\/\//.test(src.url)} onPress={async () => (await act('src', () => post('/v1/admin/lessons/sources', src))) && setSrc({ url: '', label: '' })} />
                  </V>
                  {d.sources.length > 0 && (
                    <V c="flex-1">
                      <Cta variant="soft" icon={null} h="h-10" label={L('Check now', 'Vérifier')} loading={busy === 'check'} onPress={() => act('check', () => post('/v1/admin/lessons/sources/check', {}, { timeout: 175000 }))} />
                    </V>
                  )}
                </V>
              </Card>
            )}
          </Section>
          <Pill text={L('Original text only: never copied from textbooks or past papers', 'Texte original seulement : jamais copié de manuels ou d’épreuves')} />
        </V>
      </Screen>
      <Modal visible={Boolean(open)} animationType="slide" onRequestClose={() => setOpen(null)}>
        {open && (
          <DraftView
            d={open}
            L={L}
            owner={owner}
            busy={busy}
            onClose={() => setOpen(null)}
            onDecide={async (decision) => {
              const r = await act(decision, () => post(`/v1/admin/lessons/drafts/${open.id}`, { decision }), decision === 'approve' ? L('Approved: it reaches phones with the next pack.', 'Approuvée : elle arrive sur les téléphones avec le prochain paquet.') : L('Sent back: it is written again on a later night.', 'Renvoyée : elle sera réécrite une prochaine nuit.'));
              if (r) setOpen(null);
            }}
          />
        )}
      </Modal>
    </V>
  );
}
