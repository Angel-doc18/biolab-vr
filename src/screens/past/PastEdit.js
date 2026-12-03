// The past papers a person added (Klass8 on the admin console, or a teacher
// for their classes), and a new one: subject, year, paper. Opens the editor.
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import * as userApi from '../../api/client';
import * as adminApi from '../../api/adminClient';
import { API_BASE } from '../../api/base';
import { SUBJECTS } from '../../data/subjects';

export const pastApi = (admin) => ({ api: admin ? adminApi : userApi, base: admin ? '/v1/admin/past' : '/v1/teacher/past' });

export const statusLine = (p, L) => {
  const j = p.job;
  if (j?.running) return j.kind === 'extract' ? `${L('Reading the pages', 'Lecture des pages')} ${j.done}/${j.total}` : `${L('Solving', 'Résolution')} ${j.done}/${j.total}`;
  if (p.status === 'published') return L('Published', 'Publiée');
  if (p.questions && p.solved >= p.questions) return L('Solved: ready to publish', 'Résolue : prête à publier');
  if (p.questions) return `${p.solved || 0}/${p.questions} ${L('solved', 'résolues')}`;
  return L('Add the pages', 'Ajoutez les pages');
};

export default function PastEdit({ navigation, route }) {
  const admin = Boolean(route.params?.admin);
  const { api, base } = pastApi(admin);
  const { prefs } = useApp();
  const L = useL();
  const lang = prefs.lang;
  const [papers, setPapers] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null); // the new paper being made
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setPapers((await api.get(base)).papers);
    } catch (e) {
      setError(e);
    }
  }, [api, base]);
  useEffect(() => {
    load();
    return navigation.addListener('focus', load);
  }, [load, navigation]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.post(base, { subject: form.subject, year: Number(form.year), paper: form.paper, session: form.session.trim() || undefined, minutes: form.minutes ? Number(form.minutes) : undefined });
      setForm(null);
      navigation.navigate('PastEditor', { admin, id: r.paper.id });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const level = form?.level || 'O';
  return (
    <Screen keyboard header={<StackHeader title={admin ? L('GCE past papers', 'Épreuves du GCE') : L('My past papers', 'Mes épreuves')} avatar={false} />}>
      <V c="gap-space-md pt-space-md pb-space-xl">
        <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
          {admin
            ? L('Add a paper Klass8 has the right to publish: photograph its pages (or send its PDF). Klass8 copies every question exactly as printed, solves each one once, step by step, and everyone gets it with all the answers, offline.', 'Ajoutez une épreuve que Klass8 a le droit de publier : photographiez ses pages (ou envoyez son PDF). Klass8 copie chaque question telle qu’imprimée, résout chacune une fois, pas à pas, et tout le monde la reçoit avec les réponses, hors ligne.')
            : L('Add a paper for your classes: photograph its pages (or send its PDF). Klass8 copies every question exactly as printed and solves each one step by step; your students get it with all the answers, offline.', 'Ajoutez une épreuve pour vos classes : photographiez ses pages (ou envoyez son PDF). Klass8 copie chaque question telle qu’imprimée et résout chacune pas à pas ; vos élèves la reçoivent avec les réponses, hors ligne.')}
        </T>
        {admin && adminApi.currentAdmin()?.can?.owner && (
          <P
            c="flex-row items-center gap-space-sm"
            onPress={async () => {
              try {
                // a signed link for 15 minutes: one zip, a folder per subject and per paper
                const { url } = await adminApi.get('/v1/admin/past/export/link');
                const full = `${API_BASE}${url}`;
                if (Platform.OS === 'web') window.location.assign(full);
                else await Linking.openURL(full);
              } catch (e) {
                setError(e);
              }
            }}
            accessibilityRole="button"
          >
            <Ic n="folder_zip" s={22} c="primary-container" />
            <T c="font-label-lg text-label-lg text-primary-container flex-1">{L('Download every past paper (one folder, zip)', 'Télécharger toutes les épreuves (un dossier, zip)')}</T>
          </P>
        )}
        {!form ? (
          <Cta label={L('New paper', 'Nouvelle épreuve')} icon="add" onPress={() => setForm({ level: 'O', subject: null, year: String(new Date().getFullYear() - 1), paper: 1, session: 'June', minutes: '' })} />
        ) : (
          <V c="bg-surface-container-lowest rounded-xl p-space-md gap-space-sm border border-surface-container">
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
              {L('New paper', 'Nouvelle épreuve')}
            </T>
            <V c="flex-row gap-space-xs">
              {['O', 'A'].map((lv) => (
                <P key={lv} c={`flex-1 h-10 rounded-lg items-center justify-center border ${level === lv ? 'bg-primary-container border-primary-container' : 'border-outline-variant'}`} onPress={() => setForm((f) => ({ ...f, level: lv, subject: null }))}>
                  <T c="font-label-md text-label-md" style={{ color: level === lv ? '#ffffff' : undefined, fontWeight: '700' }}>
                    {lv === 'O' ? L('Ordinary Level', 'Niveau O') : L('Advanced Level', 'Niveau A')}
                  </T>
                </P>
              ))}
            </V>
            <V c="flex-row flex-wrap gap-1.5">
              {SUBJECTS.filter((s) => s.level === level).map((s) => (
                <P key={s.id} c={`px-3 py-1.5 rounded-full border ${form.subject === s.id ? 'bg-primary-container border-primary-container' : 'border-outline-variant'}`} onPress={() => setForm((f) => ({ ...f, subject: s.id }))}>
                  <T c="font-label-md text-label-md" style={{ color: form.subject === s.id ? '#ffffff' : undefined }}>
                    {lang === 'fr' ? s.fr : s.en}
                  </T>
                </P>
              ))}
            </V>
            <V c="flex-row gap-space-xs">
              {[1, 2, 3].map((n) => (
                <P key={n} c={`flex-1 h-10 rounded-lg items-center justify-center border ${form.paper === n ? 'bg-primary-container border-primary-container' : 'border-outline-variant'}`} onPress={() => setForm((f) => ({ ...f, paper: n }))}>
                  <T c="font-label-md text-label-md" style={{ color: form.paper === n ? '#ffffff' : undefined, fontWeight: '700' }}>{`${L('Paper', 'Épreuve')} ${n}`}</T>
                </P>
              ))}
            </V>
            <V c="flex-row gap-space-xs">
              <V c="flex-1 gap-1">
                <T c="font-label-sm text-label-sm text-on-surface-variant">{L('Year', 'Année')}</T>
                <Input c="h-11 px-space-sm rounded-lg border border-outline-variant font-body-md text-body-md text-on-surface" value={form.year} onChangeText={(t) => setForm((f) => ({ ...f, year: t.replace(/\D/g, '').slice(0, 4) }))} keyboardType="number-pad" />
              </V>
              <V c="flex-1 gap-1">
                <T c="font-label-sm text-label-sm text-on-surface-variant">{L('Session', 'Session')}</T>
                <Input c="h-11 px-space-sm rounded-lg border border-outline-variant font-body-md text-body-md text-on-surface" value={form.session} onChangeText={(t) => setForm((f) => ({ ...f, session: t.slice(0, 20) }))} />
              </V>
              <V c="flex-1 gap-1">
                <T c="font-label-sm text-label-sm text-on-surface-variant">{L('Minutes', 'Minutes')}</T>
                <Input c="h-11 px-space-sm rounded-lg border border-outline-variant font-body-md text-body-md text-on-surface" value={form.minutes} onChangeText={(t) => setForm((f) => ({ ...f, minutes: t.replace(/\D/g, '').slice(0, 3) }))} keyboardType="number-pad" placeholder="90" />
              </V>
            </V>
            <ErrorNote error={error} />
            <V c="flex-row gap-space-xs">
              <V c="flex-1">
                <Cta variant="dark" icon={null} h="h-11" label={L('Create', 'Créer')} loading={busy} disabled={!form.subject || form.year.length !== 4} onPress={create} />
              </V>
              <V c="flex-1">
                <Cta variant="soft" icon={null} h="h-11" label={L('Cancel', 'Annuler')} onPress={() => setForm(null)} />
              </V>
            </V>
          </V>
        )}
        {!form && <ErrorNote error={error} />}
        {(papers || []).map((p) => (
          <P key={p.id} c="bg-surface-container-lowest rounded-xl p-space-md flex-row items-center gap-space-sm border border-surface-container" onPress={() => navigation.navigate('PastEditor', { admin, id: p.id })}>
            <Ic n={p.status === 'published' ? 'public' : p.job?.running ? 'hourglass_top' : 'edit_document'} s={24} c={p.status === 'published' ? 'secondary' : 'primary-container'} />
            <V c="flex-1 gap-0.5">
              <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                {p.title}
              </T>
              <T c="font-body-sm text-body-sm text-on-surface-variant">{`${statusLine(p, L)}${p.questions ? `, ${p.questions} ${L('questions', 'questions')}` : ''}`}</T>
            </V>
            <Ic n="chevron_right" c="outline" />
          </P>
        ))}
      </V>
    </Screen>
  );
}
