// One GCE past paper: sit it (multiple choice timed and marked on the phone),
// download it as a PDF (questions only, with every solution, or the marking
// guide), and every question to open, answer, or watch solved on the board.
// The paper is kept on the phone the first time it opens, so all of this
// works without internet.
import { useEffect, useState } from 'react';
import { Ic, P, T, V } from '../../ui/kit';
import { ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { forgetPack, openPaper } from '../../lib/pastPapers';
import { shareStudyPdf } from '../../lib/studyPdf';
import { pdfArgs } from '../../lib/pastPapers';

function Action({ icon, title, sub, onPress, busy, tint = '#02287b' }) {
  return (
    <P c="bg-surface-container-lowest rounded-xl p-space-sm gap-1 border border-surface-container shadow-sm" style={{ width: '48.5%' }} onPress={onPress} disabled={busy} scale={0.98} accessibilityRole="button" accessibilityLabel={title}>
      <V c="w-10 h-10 rounded-lg items-center justify-center" style={{ backgroundColor: `${tint}1a` }}>
        <Ic n={busy ? 'hourglass_top' : icon} s={22} c="primary-container" />
      </V>
      <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
        {title}
      </T>
      {!!sub && <T c="font-body-sm text-body-sm text-on-surface-variant">{sub}</T>}
    </P>
  );
}

const firstLine = (q) => String(q.text || q.parts?.[0]?.text || '').replace(/\s+/g, ' ').trim();

export default function PastPaper({ navigation, route }) {
  const { prefs } = useApp();
  const L = useL();
  const lang = prefs.lang;
  const { id, version, title } = route.params || {};
  const [pack, setPack] = useState(null);
  const [error, setError] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [toast, showToast] = useToast();

  useEffect(() => {
    let live = true;
    openPaper(id, version).then(
      (p) => live && setPack(p),
      (e) => live && setError(e)
    );
    return () => {
      live = false;
    };
  }, [id, version]);

  const makePdf = async (variant) => {
    setPdf(variant);
    try {
      await shareStudyPdf(pdfArgs(pack, variant, lang));
    } catch (e) {
      showToast(e?.message || L('The PDF could not be made.', 'Le PDF n’a pas pu être créé.'));
    } finally {
      setPdf(null);
    }
  };

  const mcq = pack ? pack.questions.filter((q) => q.kind === 'mcq').length : 0;
  const structured = pack ? pack.questions.length - mcq : 0;
  return (
    <V c="flex-1">
      <Screen header={<StackHeader title={pack?.title || title || L('Past paper', 'Épreuve')} avatar={false} />}>
        <V c="gap-space-md pt-space-md pb-space-xl">
          <ErrorNote error={error} />
          {!pack && !error && <T c="font-body-md text-body-md text-on-surface-variant">{L('Opening the paper...', 'Ouverture de l’épreuve...')}</T>}
          {pack && (
            <>
              <V c="gap-1">
                <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
                  {[
                    `${pack.questions.length} ${L('questions', 'questions')}`,
                    mcq && structured ? `${mcq} ${L('multiple choice', 'QCM')}, ${structured} ${L('structured', 'structurées')}` : null,
                    pack.minutes ? `${pack.minutes} min` : null,
                    pack.teacher ? `${L('added by', 'ajoutée par')} ${pack.teacher}` : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </T>
                <V c="flex-row items-center gap-1">
                  <Ic n="offline_pin" s={16} c="secondary" />
                  <T c="font-label-sm text-label-sm text-on-surface-variant">{L('On this phone: works without internet', 'Sur ce téléphone : marche sans internet')}</T>
                </V>
              </V>

              <V c="flex-row flex-wrap justify-between" style={{ rowGap: 8 }}>
                {mcq > 0 && <Action icon="timer" title={L('Sit the paper', 'Composer')} sub={L('Timed, then marked with every correction', 'Chronométré, puis corrigé avec chaque correction')} onPress={() => navigation.navigate('PastSit', { id: pack.id, version: pack.version })} />}
                {structured > 0 && <Action icon="edit_note" title={L('Answer the questions', 'Répondre aux questions')} sub={L('Write your answers; Klass8 marks each one', 'Écrivez vos réponses ; Klass8 corrige chacune')} onPress={() => navigation.navigate('PastQuestion', { id: pack.id, version: pack.version, index: pack.questions.findIndex((q) => q.kind !== 'mcq'), mode: 'answer' })} />}
                <Action icon="description" title={L('Questions (PDF)', 'Questions (PDF)')} sub={L('To print or answer on paper', 'À imprimer ou faire sur papier')} busy={pdf === 'test'} onPress={() => makePdf('test')} />
                <Action icon="menu_book" title={L('Questions and solutions (PDF)', 'Questions et solutions (PDF)')} sub={L('Every step explained', 'Chaque étape expliquée')} busy={pdf === 'full'} onPress={() => makePdf('full')} />
                <Action icon="fact_check" title={L('Answers and marking guide (PDF)', 'Réponses et barème (PDF)')} busy={pdf === 'guide'} onPress={() => makePdf('guide')} />
              </V>

              <V c="gap-space-xs">
                <T c="font-label-sm text-label-sm text-on-surface-variant">{L('The questions', 'Les questions')}</T>
                {pack.questions.map((q, i) => (
                  <P key={q.id} c="bg-surface-container-lowest rounded-xl p-space-sm flex-row items-center gap-space-sm border border-surface-container" onPress={() => navigation.navigate('PastQuestion', { id: pack.id, version: pack.version, index: i })} accessibilityRole="button">
                    <V c="w-10 h-10 rounded-lg items-center justify-center bg-surface-container">
                      <T c="font-label-lg text-label-lg text-primary-container" style={{ fontWeight: '800' }}>
                        {q.label}
                      </T>
                    </V>
                    <V c="flex-1 gap-0.5">
                      <T c="font-body-md text-body-md text-on-surface" numberOfLines={2}>
                        {firstLine(q)}
                      </T>
                      <T c="font-label-sm text-label-sm text-on-surface-variant">
                        {[q.kind === 'mcq' ? L('Multiple choice', 'QCM') : `${(q.parts || []).length ? `${q.parts.length} ${L('parts', 'parties')}` : L('Structured', 'Structurée')}`, q.marks ? `${q.marks} ${L(q.marks === 1 ? 'mark' : 'marks', q.marks === 1 ? 'point' : 'points')}` : null, q.figure ? L('figure', 'figure') : null].filter(Boolean).join(', ')}
                      </T>
                    </V>
                    <Ic n="chevron_right" c="outline" />
                  </P>
                ))}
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
