// One GCE past paper: sit it (multiple choice timed and marked on the phone),
// solve it on the board like a teacher in class (PastClass), download it as a PDF (the paper in black and white as the GCE prints it,
// with every solution, or the marking guide; a Klass8 GCE paper is 50 FCFA to
// download, its solutions then free), and every question to open, answer, or watch solved on the board.
// The paper is kept on the phone the first time it opens, so all of this
// works without internet.
import { useNoCapture } from '../../lib/noCapture';
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator } from 'react-native';
import { Ic, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { SubjectIcon } from '../../ui/hub';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { forgetPack, openPaper, pdfArgs } from '../../lib/pastPapers';
import { shareStudyPdf } from '../../lib/studyPdf';
import { gceGuideHtml, gcePaperHtml, savePdf } from '../../lib/testPdf';
import { get, post } from '../../api/client';
import { STORE_BUILD } from '../../lib/payments';
import { subjectName } from '../../data/subjects';
import { duration } from './PastPapers';
import { askUpgrade, isLocked } from '../../lib/access';
import { unlockAudio } from '../../lib/voice';

function Fact({ icon, text }) {
  return (
    <V c="flex-row items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-low">
      <Ic n={icon} s={15} c="primary-container" />
      <T c="font-label-sm text-label-sm text-on-surface">{text}</T>
    </V>
  );
}

function DownloadRow({ icon, title, sub, busy, onPress, first }) {
  return (
    <P c={`flex-row items-center gap-space-sm px-space-md py-space-sm ${first ? '' : 'border-t border-surface-container'}`} onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={title}>
      <V c="w-10 h-10 rounded-xl bg-surface-container-low items-center justify-center">
        <Ic n={icon} s={22} c="primary-container" />
      </V>
      <V c="flex-1 gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '600' }}>
          {title}
        </T>
        <T c="font-body-sm text-body-sm text-on-surface-variant">{sub}</T>
      </V>
      {busy ? <ActivityIndicator /> : <Ic n="download" s={22} c="primary-container" />}
    </P>
  );
}

const firstLine = (q) => String(q.text || q.parts?.[0]?.text || '').replace(/\s+/g, ' ').trim();

export default function PastPaper({ navigation, route }) {
  useNoCapture();
  const { prefs } = useApp();
  const L = useL();
  const lang = prefs.lang;
  const { id, version, title } = route.params || {};
  const [pack, setPack] = useState(null);
  const [error, setError] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [access, setAccess] = useState(null); // { download, free, price, credits }
  const [unlocking, setUnlocking] = useState(false);
  const [toast, showToast] = useToast();

  // whether this paper may be downloaded (kept on the phone for offline use)
  const accessKey = `k8:paperAccess:${id}`;
  useFocusEffect(
    useCallback(() => {
      get(`/v1/past/${id}/access`)
        .then((a) => (setAccess(a), a.download && AsyncStorage.setItem(accessKey, '1').catch(() => {})))
        .catch(() => AsyncStorage.getItem(accessKey).then((v) => setAccess((x) => x || { download: v === '1', price: 50, credits: 0 }), () => {}));
    }, [id, accessKey])
  );
  const unlock = async () => {
    setUnlocking(true);
    try {
      const a = await post(`/v1/past/${id}/unlock`, {});
      setAccess(a);
      if (a.download) AsyncStorage.setItem(accessKey, '1').catch(() => {});
      showToast(L('Unlocked. Download the paper and its solutions.', 'Débloquée. Téléchargez l’épreuve et ses solutions.'));
    } catch (e) {
      showToast(e?.message || L('It could not be unlocked.', 'Impossible de débloquer.'), 'error');
    } finally {
      setUnlocking(false);
    }
  };

  useEffect(() => {
    let live = true;
    openPaper(id, version).then(
      (p) => live && setPack(p),
      (e) => {
        if (!live) return;
        // a GCE paper kept as its printed pages opens in the reader
        if (e?.code === 'read_only') navigation.replace('PastRead', { id, doc: true, title });
        else setError(e);
      }
    );
    return () => {
      live = false;
    };
  }, [id, version, navigation, title]);

  const makePdf = async (variant) => {
    setPdf(variant);
    try {
      // the paper and its marking guide as the GCE prints them (black on
      // white); the full solutions in Klass8's own layout
      const subject = subjectName(pack.subject, 'en');
      if (variant === 'test') await savePdf(gcePaperHtml(pack, subject), `${subject} Paper ${pack.paper} ${pack.year}`);
      else if (variant === 'guide') await savePdf(gceGuideHtml(pack, subject), `${subject} Paper ${pack.paper} ${pack.year} marking guide`);
      else await shareStudyPdf(pdfArgs(pack, variant, lang));
    } catch (e) {
      showToast(e?.message || L('The PDF could not be made.', 'Le PDF n’a pas pu être créé.'), 'error');
    } finally {
      setPdf(null);
    }
  };

  const mcq = pack ? pack.questions.filter((q) => q.kind === 'mcq').length : 0;
  const structured = pack ? pack.questions.length - mcq : 0;
  const openQ = (i, mode) => navigation.navigate('PastQuestion', { id: pack.id, version: pack.version, index: i, mode });
  return (
    <V c="flex-1">
      <Screen header={<StackHeader title={pack ? `${subjectName(pack.subject, lang)} ${L('Paper', 'Épreuve')} ${pack.paper}` : title || L('Past paper', 'Épreuve')} avatar={false} />}>
        <V c="gap-space-lg pt-space-md pb-space-xl">
          {error?.status === 402 ? (
            <V c="items-center gap-space-sm p-space-lg rounded-2xl bg-surface-container-lowest border border-surface-container">
              <Ic n="lock" s={32} c="primary-container" />
              <T c="font-label-lg text-label-lg text-on-surface text-center" style={{ fontWeight: '700' }}>{route.params?.doc ? L('The solutions come with full access', 'Les solutions sont dans l’accès complet') : L('Practice papers come with full access', 'Les épreuves d’entraînement sont dans l’accès complet')}</T>
              <T c="font-body-sm text-body-sm text-on-surface-variant text-center">{route.params?.doc ? L('Reading the GCE papers stays free for everyone. Full access adds every answer, solved on the board, the marking of a sat paper and the answers as a PDF.', 'Lire les annales du GCE reste gratuit pour tous. L’accès complet ajoute chaque réponse résolue au tableau, la correction d’une épreuve composée et les réponses en PDF.') : L('GCE past papers stay free for everyone.', 'Les annales du GCE restent gratuites pour tous.')}</T>
              <Cta label={L('See access', 'Voir l’accès')} icon="arrow_forward" onPress={() => navigation.navigate('Paywall')} />
            </V>
          ) : (
            <ErrorNote error={error} />
          )}
          {!pack && !error && (
            <V c="items-center gap-space-sm py-space-xl">
              <ActivityIndicator />
              <T c="font-body-md text-body-md text-on-surface-variant">{L('Opening the paper...', 'Ouverture de l’épreuve...')}</T>
            </V>
          )}
          {pack && (
            <>
              <V c="rounded-2xl p-space-md gap-space-sm bg-surface-container-lowest border border-surface-container shadow-sm">
                <V c="flex-row items-center gap-space-sm">
                  <SubjectIcon id={pack.subject} size={52} />
                  <V c="flex-1 gap-0.5">
                    <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '800' }}>
                      {`${L('Paper', 'Épreuve')} ${pack.paper}, ${pack.session ? `${pack.session} ` : ''}${pack.year}`}
                    </T>
                    <T c="font-body-sm text-body-sm text-on-surface-variant">{`GCE ${pack.level === 'A' ? L('Advanced Level', 'Niveau avancé') : L('Ordinary Level', 'Niveau ordinaire')}, ${subjectName(pack.subject, lang)}`}</T>
                  </V>
                </V>
                <V c="flex-row flex-wrap gap-1.5">
                  <Fact icon="help" text={`${pack.questions.length} ${L('questions', 'questions')}`} />
                  {mcq > 0 && structured > 0 && <Fact icon="list" text={`${mcq} ${L('multiple choice', 'QCM')}, ${structured} ${L('structured', 'structurées')}`} />}
                  {!!pack.minutes && <Fact icon="schedule" text={duration(pack.minutes)} />}
                  <Fact icon="offline_pin" text={L('Saved offline', 'Gardée hors ligne')} />
                </V>
                {!!pack.teacher && <T c="font-body-sm text-body-sm text-secondary">{`${L('Added by', 'Ajoutée par')} ${pack.teacher}`}</T>}
                {mcq > 0 ? (
                  <>
                    <Cta label={L('Sit the paper', 'Composer l’épreuve')} icon="timer" onPress={() => navigation.navigate('PastSit', { id: pack.id, version: pack.version })} />
                    <Cta variant="soft" icon={null} lead="description" h="h-11" label={L('Read the paper', 'Lire l’épreuve')} onPress={() => navigation.navigate('PastRead', { id: pack.id, version: pack.version, doc: !!pack.document })} />
                  </>
                ) : (
                  <Cta label={L('Start answering', 'Commencer à répondre')} icon="edit_note" onPress={() => openQ(0, 'answer')} />
                )}
                {mcq > 0 && structured > 0 && <Cta variant="soft" icon={null} lead="edit_note" h="h-11" label={L('Answer the structured questions', 'Répondre aux questions structurées')} onPress={() => openQ(pack.questions.findIndex((q) => q.kind !== 'mcq'), 'answer')} />}
                {pack.questions.some((q) => q.solution) && (
                  <Cta variant="soft" icon={null} lead="co_present" h="h-11" label={L('Solve the whole paper on the board', 'Résoudre toute l’épreuve au tableau')} onPress={() => (isLocked() ? askUpgrade('solution') : (unlockAudio(), navigation.navigate('PastClass', { id: pack.id, version: pack.version })))} />
                )}
              </V>

              {pack.document ? (
                <V c="gap-space-xs">
                  <T c="font-label-lg text-label-lg text-on-surface px-1" style={{ fontWeight: '800' }}>
                    {L('Download', 'Télécharger')}
                  </T>
                  <V c="rounded-2xl bg-surface-container-lowest border border-surface-container overflow-hidden">
                    <DownloadRow first icon="fact_check" title={L('Answers and solutions', 'Réponses et solutions')} sub={L('Numbered like the questions, every step worked out', 'Numérotées comme les questions, chaque étape détaillée')} busy={pdf === 'answers'} onPress={() => makePdf('answers')} />
                  </V>
                </V>
              ) : access?.download ? (
                <V c="gap-space-xs">
                  <T c="font-label-lg text-label-lg text-on-surface px-1" style={{ fontWeight: '800' }}>
                    {L('Download', 'Télécharger')}
                  </T>
                  <V c="rounded-2xl bg-surface-container-lowest border border-surface-container overflow-hidden">
                  <DownloadRow first icon="description" title={L('The paper', 'L’épreuve')} sub={L('As the GCE prints it, in black and white', 'Telle que le GCE l’imprime, en noir et blanc')} busy={pdf === 'test'} onPress={() => makePdf('test')} />
                  <DownloadRow icon="menu_book" title={L('Questions and full solutions', 'Questions et solutions complètes')} sub={L('Every step explained, as on the board', 'Chaque étape expliquée, comme au tableau')} busy={pdf === 'full'} onPress={() => makePdf('full')} />
                  <DownloadRow icon="fact_check" title={L('Answers and marking guide', 'Réponses et barème')} sub={L('To check your answers quickly', 'Pour vérifier vos réponses vite')} busy={pdf === 'guide'} onPress={() => makePdf('guide')} />
                </V>
                </V>
              ) : access && !access.closed && !STORE_BUILD ? (
                <V c="rounded-2xl border border-surface-container bg-surface-container-lowest p-space-md gap-space-sm">
                  <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '800' }}>
                    {L(`Download this paper: ${access.price} FCFA`, `Télécharger cette épreuve : ${access.price} FCFA`)}
                  </T>
                  <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
                    {L('You get the paper as the GCE prints it, then its full solutions and marking guide free. Answering it in the app stays free.', 'Vous recevez l’épreuve telle que le GCE l’imprime, puis ses solutions complètes et son barème gratuitement. La faire dans l’application reste gratuit.')}
                  </T>
                  {access.credits > 0 ? (
                    <Cta variant="dark" icon={null} lead="lock_open" h="h-11" label={L(`Use 1 paper credit (${access.credits} left)`, `Utiliser 1 crédit (${access.credits} restant${access.credits > 1 ? 's' : ''})`)} loading={unlocking} onPress={unlock} />
                  ) : (
                    <>
                      <V c="flex-row flex-wrap gap-1.5">
                        {[2, 5, 10].map((n) => (
                          <P key={n} c="px-3 py-2 rounded-full border border-primary-container" onPress={() => navigation.navigate('Pay', { plan: 'papers', papers: n, paperId: id })} accessibilityRole="button">
                            <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                              {`${n} ${L('papers', 'épreuves')}, ${n * access.price} FCFA`}
                            </T>
                          </P>
                        ))}
                      </V>
                      <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
                        {L('Mobile money takes at least 100 FCFA, so papers come two or more at a time. This paper is unlocked as soon as you pay; the others wait as credits.', 'Le mobile money demande au moins 100 FCFA : les épreuves se prennent par deux ou plus. Celle-ci est débloquée dès le paiement ; les autres restent en crédits.')}
                      </T>
                    </>
                  )}
                </V>
              ) : null}

              <V c="gap-space-xs">
                <T c="font-label-lg text-label-lg text-on-surface px-1" style={{ fontWeight: '800' }}>
                  {L('Questions', 'Questions')}
                </T>
                <V c="rounded-2xl bg-surface-container-lowest border border-surface-container overflow-hidden">
                  {pack.questions.map((q, i) => (
                    <P key={q.id} c={`flex-row items-start gap-space-sm px-space-md py-space-sm ${i ? 'border-t border-surface-container' : ''}`} onPress={() => openQ(i)} accessibilityRole="button" accessibilityLabel={`${L('Question', 'Question')} ${q.label}`}>
                      <T c="font-label-lg text-label-lg text-primary-container" style={{ fontWeight: '800', minWidth: 34, paddingTop: 1 }}>
                        {`${q.label}.`}
                      </T>
                      <V c="flex-1 gap-0.5">
                        <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 21 }} numberOfLines={2}>
                          {firstLine(q)}
                        </T>
                        <V c="flex-row items-center gap-space-xs">
                          <T c="font-label-sm text-label-sm text-on-surface-variant">
                            {[q.kind === 'mcq' ? L('Multiple choice', 'QCM') : (q.parts || []).length ? `${q.parts.length} ${L('parts', 'parties')}` : L('Structured', 'Structurée'), q.marks ? `${q.marks} ${L(q.marks === 1 ? 'mark' : 'marks', q.marks === 1 ? 'point' : 'points')}` : null].filter(Boolean).join(', ')}
                          </T>
                          {q.figure && <Ic n="image" s={14} c="outline" />}
                          {q.held && <T c="font-label-sm text-label-sm text-tertiary">{L('Answer being checked', 'Réponse en vérification')}</T>}
                        </V>
                      </V>
                      <Ic n="chevron_right" s={22} c="outline" />
                    </P>
                  ))}
                </V>
              </V>

              <P
                c="self-center py-space-xs"
                onPress={async () => {
                  await forgetPack(pack.id);
                  showToast(L('Removed from this phone. It downloads again when you open it.', 'Retirée du téléphone. Elle se télécharge à nouveau à l’ouverture.'));
                  navigation.goBack();
                }}
              >
                <T c="font-label-md text-label-md text-on-surface-variant">{L('Remove from this phone', 'Retirer du téléphone')}</T>
              </P>
            </>
          )}
        </V>
      </Screen>
      {toast}
    </V>
  );
}
