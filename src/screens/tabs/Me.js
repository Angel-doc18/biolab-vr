import { useEffect, useState } from 'react';
import { Avatar, Bar, Ic, P, T, V } from '../../ui/kit';
import { Screen, TabHeader } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { isFrancophone } from '../../data/subjects';
import ChargesCard from '../../ui/ChargesCard';
import InviteCard from '../../ui/InviteCard';
import { useL, useLang } from '../../i18n';
import { examSubject, iso } from '../../state/progress';
import { gradeFor } from '../../state/selectors';
import { subjectName } from '../../data/subjects';
import { Section } from './Home';
import { VOICES, setVoice, speak } from '../../lib/voice';
import { get } from '../../api/client';
import { pickProfilePhoto } from '../../lib/photo';
import { ViewAsButtons, usePartnerViewAs, useViewAs } from '../../ui/ViewAs';
import CommunityLinks from '../../ui/CommunityLinks';
import { STORE_BUILD } from '../../lib/payments';
import { useLocked } from '../../ui/Upgrade';

function MenuRow({ title, sub, onPress, first }) {
  return (
    <P c={`flex-row items-center justify-between gap-space-sm p-space-md ${first ? '' : 'border-t border-surface-container'}`} onPress={onPress} scale={0.99}>
      <V c="flex-1 gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '600' }}>
          {title}
        </T>
        {!!sub && (
          <T c="font-body-sm text-body-sm text-on-surface-variant" numberOfLines={2}>
            {sub}
          </T>
        )}
      </V>
      <Ic n="chevron_right" s={20} c="outline" />
    </P>
  );
}

const DAYS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_FR = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export default function Me({ navigation }) {
  const { user, pro, progress, stats, logout, prefs, savePrefs, subjects, setSubject, avatar, saveAvatar, removeAvatar } = useApp();
  const L = useL();
  // Profile picture: tap the picture to take a photo, choose one or remove it.
  const [photoMenu, setPhotoMenu] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState(null);
  const changePhoto = async (source) => {
    setPhotoError(null);
    try {
      const photo = await pickProfilePhoto(source);
      if (!photo) return;
      setPhotoBusy(true);
      await saveAvatar(photo);
      setPhotoMenu(false);
    } catch (e) {
      setPhotoError(e?.message || L('The picture could not be saved. Try again.', 'La photo n’a pas pu être enregistrée. Réessayez.'));
    } finally {
      setPhotoBusy(false);
    }
  };
  const dropPhoto = async () => {
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      await removeAvatar();
      setPhotoMenu(false);
    } catch (e) {
      setPhotoError(e?.message || L('The picture could not be removed. Try again.', 'La photo n’a pas pu être supprimée. Réessayez.'));
    } finally {
      setPhotoBusy(false);
    }
  };
  // The paid voice engine has a man's and a woman's English voice; the server
  // says which voices it offers, and the choice is shown only when there is one.
  const [voiceChoice, setVoiceChoice] = useState(false);
  useEffect(() => {
    get('/v1/health', { auth: false })
      .then((h) => setVoiceChoice((h?.voices || []).length > 1))
      .catch(() => {});
  }, []);
  // Each tap switches voice and plays a sample.
  const changeVoice = () => {
    const at = VOICES.en.findIndex((v) => v.id === prefs.voice);
    const next = VOICES.en[(Math.max(0, at) + 1) % VOICES.en.length].id;
    setVoice(next);
    savePrefs({ voice: next });
    speak(L('This is the voice that will explain diagrams and practicals to you.', 'Voici la voix qui vous expliquera les schémas et les travaux pratiques.'), { lang: prefs.lang });
  };
  const lang = useLang();
  const student = user?.role === 'student';
  // Practice grade per subject from the last three Paper 1 attempts.
  const scoresLocked = useLocked();
  const predicted = (id) => {
    if (scoresLocked) return null;
    const p1 = progress.exams.filter((e) => e.kind === 'p1' && examSubject(e) === id).slice(-3);
    return p1.length ? gradeFor(Math.round(p1.reduce((a, e) => a + e.pct, 0) / p1.length)) : null;
  };
  // This week, Monday first.
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return { key: iso(d), future: d > new Date(), done: progress.days.includes(iso(d)) };
  });
  const until = user?.proUntil ? new Date(user.proUntil).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', day: 'numeric' }) : null;
  const partner = user?.role === 'partner';
  const role = student
    ? [user?.className, user?.schoolName].filter(Boolean).join(', ')
    : user?.role === 'teacher'
      ? [L('Teacher', 'Enseignant'), user?.schoolName].filter(Boolean).join(', ')
      : partner
        ? [L('Klass8 ambassador', 'Ambassadeur Klass8'), user?.schoolName].filter(Boolean).join(', ')
        : L('Parent or guardian', 'Parent ou tuteur');

  return (
    <Screen bg="bg-surface" header={<TabHeader title={L('Me', 'Moi')} subtitle={user?.name || ''} />}>
      <V c="pb-space-lg gap-space-lg pt-space-md">
        {!!user?.preview && (user.previewBy === 'partner' ? <PartnerPreviewCard navigation={navigation} role={user.role} /> : <PreviewCard navigation={navigation} role={user.role} />)}
        {user?.role === 'partner' && user?.special && !user?.preview && <SpecialPartnerCard navigation={navigation} />}
        <V c="flex-row items-center gap-space-md">
          <P onPress={() => setPhotoMenu((x) => !x)} accessibilityRole="button" accessibilityLabel={L('Change profile picture', 'Changer la photo de profil')} hitSlop={6}>
            <Avatar name={user?.name} size={64} uri={avatar} />
            <V c="absolute w-6 h-6 rounded-full bg-primary-container items-center justify-center" style={{ right: -4, bottom: -4, borderWidth: 2, borderColor: '#ffffff' }}>
              <Ic n="photo_camera" s={13} c="on-primary" fill />
            </V>
          </P>
          <V c="flex-1 gap-0.5">
            <T c="font-headline-md text-headline-md text-on-surface" style={{ fontWeight: '700' }} numberOfLines={1}>
              {user?.name}
            </T>
            {!!role && (
              <T c="font-body-sm text-body-sm text-on-surface-variant" numberOfLines={1}>
                {role}
              </T>
            )}
            {/* A partner account has no course: its Home is Invite and earn. */}
            {!partner && (
              <P onPress={() => navigation.navigate('Paywall')} hitSlop={6}>
                <T c="font-body-sm text-body-sm text-primary-container">{pro && until ? `${L('Full course until', 'Cours complet jusqu’au')} ${until}` : pro ? L('Everything is open while Klass8 is being tested', 'Tout est ouvert pendant les tests de Klass8') : L('Free version. See the full course', 'Version gratuite. Voir le cours complet')}</T>
              </P>
            )}
          </V>
        </V>

        <ChargesCard user={user} onPress={() => navigation.navigate('Paywall')} />
        {user?.role !== 'partner' && <InviteCard navigation={navigation} slim />}

        {photoMenu && (
          <V c="bg-surface-container-lowest rounded-xl shadow-sm">
            <MenuRow first title={L('Take a photo', 'Prendre une photo')} sub={photoBusy ? L('Saving...', 'Enregistrement...') : null} onPress={() => !photoBusy && changePhoto('camera')} />
            <MenuRow title={L('Choose from your pictures', 'Choisir dans vos photos')} onPress={() => !photoBusy && changePhoto('library')} />
            {!!avatar && <MenuRow title={L('Remove the picture', 'Supprimer la photo')} onPress={() => !photoBusy && dropPhoto()} />}
            {!!photoError && (
              <T c="font-body-sm text-body-sm text-error px-space-md pb-space-md">{photoError}</T>
            )}
          </V>
        )}

        {student && (
          <Section title={L('This week', 'Cette semaine')}>
            <V c="bg-surface-container-lowest rounded-xl p-space-md shadow-sm gap-space-sm">
              <V c="flex-row justify-between items-center">
                {week.map((d, i) => (
                  <V key={d.key} c="items-center gap-1">
                    <T c="font-label-sm text-label-sm text-on-surface-variant">{(prefs.lang === 'fr' ? DAYS_FR : DAYS_EN)[i]}</T>
                    <V c={`w-8 h-8 rounded-full items-center justify-center ${d.done ? 'bg-secondary' : d.future ? 'border border-outline-variant' : 'bg-surface-container-high'}`} style={{ borderRadius: 16 }}>
                      {d.done ? <Ic n="check" s={16} c="on-secondary" /> : null}
                    </V>
                  </V>
                ))}
              </V>
              <T c="font-body-sm text-body-sm text-on-surface-variant">
                {stats.streak > 1 ? `${stats.streak} ${L('days in a row', 'jours de suite')}. ` : ''}
                {stats.minutesWeek} {L('minutes of revision this week', 'minutes de révision cette semaine')}. {L('Target grade', 'Note visée')} {user?.targetGrade || 'A'}.
              </T>
            </V>
          </Section>
        )}

        {student && (
          <Section title={L('Subjects', 'Matières')} action={L('Change', 'Modifier')} onAction={() => navigation.navigate('Subjects', { flow: 'subjects' })}>
            <V c="bg-surface-container-lowest rounded-xl shadow-sm">
              {subjects.map((id, i) => {
                const s = stats.bySubject[id];
                const grade = predicted(id);
                return (
                  <P
                    key={id}
                    c={`px-space-md py-space-sm gap-1 ${i ? 'border-t border-surface-container' : ''}`}
                    onPress={() => {
                      setSubject(id);
                      navigation.navigate('Learn');
                    }}
                    scale={0.99}
                  >
                    <V c="flex-row justify-between items-center gap-2">
                      <T c="font-body-md text-body-md text-on-surface flex-1" style={{ fontWeight: '600' }} numberOfLines={1}>
                        {subjectName(id, lang)}
                      </T>
                      <T c="font-label-md text-label-md text-on-surface-variant">
                        {s.mastery}% {L('mastered', 'maîtrisé')}
                        {grade ? `, ${L('Paper 1 grade', 'note épreuve 1')} ${grade}` : ''}
                      </T>
                    </V>
                    <Bar pct={s.mastery} c="h-1 bg-surface-container-high" fill={s.mastery >= 85 ? 'bg-secondary' : 'bg-primary-container'} />
                  </P>
                );
              })}
            </V>
          </Section>
        )}

        {/* your school: class, teacher's class, parents (or your own children and classes); partners have none */}
        {['student', 'teacher', 'parent'].includes(user?.role) && (
        <Section title={student ? L('Your school', 'Votre école') : user?.role === 'teacher' ? L('Classes and family', 'Classes et famille') : L('Your children', 'Vos enfants')}>
          <V c="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
          {student && <MenuRow first title={L('Your class', 'Votre classe')} sub={[user?.className, user?.schoolName].filter(Boolean).join(', ') || L('Not set', 'Non indiquée')} onPress={() => navigation.navigate('ClassPick', { flow: 'changeClass' })} />}
          {student && <MenuRow title={L('Join a class', 'Rejoindre une classe')} sub={L('With the code from your teacher', 'Avec le code de votre enseignant')} onPress={() => navigation.navigate('JoinClass')} />}
          {student && (
            <MenuRow
              title={L('Parent reports', 'Rapports au parent')}
              sub={user?.parentPhone ? `${L('Sent to', 'Envoyés au')} +237 ${user.parentPhone.slice(3, 6)} ••• ${user.parentPhone.slice(-3)}` : L('Share your progress with a parent', 'Partagez vos progrès avec un parent')}
              onPress={() => navigation.navigate('ParentReport')}
            />
          )}
          {student && !isFrancophone(user) && <MenuRow title={L('Lab workbook', 'Cahier de TP')} sub={`${progress.workbook.length} ${L('recorded results and drawings', 'résultats et dessins notés')}`} onPress={() => navigation.navigate('Workbook')} />}
          {user?.role === 'teacher' && <MenuRow first title={L('My classes', 'Mes classes')} sub={L('Codes, students and work set', 'Codes, élèves et travaux')} onPress={() => navigation.navigate('Main', { screen: 'Home' })} />}
          {user?.role === 'teacher' && <MenuRow title={L('Follow my child', 'Suivre mon enfant')} sub={L('Adds the parent features to this account', 'Ajoute les fonctions parent à ce compte')} onPress={() => navigation.navigate('LinkChild', { fromHome: true })} />}
          {user?.role === 'parent' && <MenuRow first title={L('Link a child', 'Lier un enfant')} sub={L('With the code shown in your child’s app', 'Avec le code affiché dans l’application de l’enfant')} onPress={() => navigation.navigate('LinkChild', { fromHome: true })} />}
          </V>
        </Section>
        )}

        {/* your account: charges, downloads, language, voice, settings, help */}
        <Section title={L('Your account', 'Votre compte')}>
          <V c="bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden">
          {['student', 'parent', 'teacher'].includes(user?.role) && <MenuRow first title={STORE_BUILD ? L('Access and vouchers', 'Accès et codes') : L('Platform charges', 'Frais de plateforme')} sub={until ? `${STORE_BUILD ? L('Full access until', 'Accès complet jusqu’au') : L('Paid until', 'Payé jusqu’au')} ${until}` : user?.role === 'parent' ? L('For you and your children', 'Pour vous et vos enfants') : null} onPress={() => navigation.navigate('Paywall')} />}
          {student && <MenuRow title={L('Downloads and storage', 'Téléchargements et stockage')} sub={L('3D models and data kept on this phone', '3D et données gardées sur ce téléphone')} onPress={() => navigation.navigate('Offline')} />}
          <MenuRow title={L('Language of the app', 'Langue de l’application')} sub={`${prefs.lang === 'fr' ? 'Français' : 'English'}. ${L('Translates the text only', 'Traduit seulement le texte')}`} onPress={() => navigation.navigate('Language', { fromSettings: true })} />
          {['student', 'parent', 'teacher'].includes(user?.role) && (
            <MenuRow
              title={L('School system', 'Sous-système')}
              sub={isFrancophone(user) ? L('Francophone school (6e to Terminale)', 'École francophone (6e à Terminale)') : L('Anglophone school (Form 1 to Upper Sixth)', 'École anglophone (Form 1 à Upper Sixth)')}
              onPress={() => navigation.navigate('SchoolSystem', { flow: student ? 'class' : 'system' })}
            />
          )}
          <MenuRow title={L('What the AI knows about you', 'Ce que l’IA sait de vous')} sub={L('Read it, or clear its notes', 'Lisez-le, ou effacez ses notes')} onPress={() => navigation.navigate('AiProfile')} />
          {voiceChoice && prefs.lang !== 'fr' && <MenuRow title={L('Tutor voice', 'Voix du tuteur')} sub={`${(VOICES.en.find((v) => v.id === prefs.voice) || VOICES.en[0])[prefs.lang === 'fr' ? 'fr' : 'en']}. ${L('Tap to hear the other voice', 'Touchez pour entendre l’autre voix')}`} onPress={changeVoice} />}
          <MenuRow title={L('Account and settings', 'Compte et réglages')} sub={L('Profile, reminders, password, deleting your account', 'Profil, rappels, mot de passe, suppression du compte')} onPress={() => navigation.navigate('Settings')} />
          <MenuRow title={L('Help, terms and privacy', 'Aide, conditions et confidentialité')} onPress={() => navigation.navigate('Legal', { doc: 'help' })} />
          </V>
        </Section>

        <CommunityLinks />

        <P c="self-center px-space-md py-space-sm" onPress={logout} hitSlop={8}>
          <T c="font-label-lg text-label-lg text-error">{L('Log out', 'Se déconnecter')}</T>
        </P>
      </V>
    </Screen>
  );
}

// Shown only on the founder's and the CTO's own preview accounts: which kind of
// account this is, a one-tap switch to the others, and the way back.
function PreviewCard({ navigation, role }) {
  const L = useL();
  const look = useViewAs(navigation);
  const NAME = { student: L('a student', 'un élève'), teacher: L('a teacher', 'un enseignant'), parent: L('a parent', 'un parent'), partner: L('an ambassador', 'un ambassadeur') };
  return (
    <V c="rounded-xl bg-surface-container-lowest border border-surface-container p-space-md gap-space-sm">
      <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
        {L('You are seeing the app as', 'Vous voyez l’application comme')} {NAME[role] || role}
      </T>
      <ViewAsButtons current={role} busy={look.busy} error={look.error} onPick={look.viewAs} />
      <P c="h-12 rounded-xl bg-primary flex-row items-center justify-center gap-2" onPress={look.backToAdmin} accessibilityRole="button">
        <Ic n="admin_panel_settings" s={20} c="on-primary" />
        <T c="font-label-lg text-label-lg text-on-primary" style={{ fontWeight: '700' }}>
          {L('Back to the admin console', 'Retour à la console')}
        </T>
      </P>
    </V>
  );
}

// A special partner (chosen by the founder or the CTO) sees the app as a
// student, a teacher or a parent with free accounts of their own, to show
// people every part of Klass8.
function SpecialPartnerCard({ navigation }) {
  const L = useL();
  const look = usePartnerViewAs(navigation);
  return (
    <V c="rounded-2xl bg-surface-container-lowest border border-surface-container p-space-md gap-space-sm">
      <V c="gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
          {L('Special ambassador: see the app as', 'Ambassadeur spécial : voir l’application comme')}
        </T>
        <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
          {L('Opens Klass8 exactly as each kind of user sees it, free. Come back from its Me page.', 'Ouvre Klass8 exactement comme chaque type d’utilisateur le voit, gratuitement. Revenez depuis sa page Moi.')}
        </T>
      </V>
      <ViewAsButtons roles={['student', 'teacher', 'parent']} busy={look.busy} error={look.error} onPick={look.viewAs} />
    </V>
  );
}

// On a special partner's preview account: switch to another kind, or go back.
function PartnerPreviewCard({ navigation, role }) {
  const L = useL();
  const look = usePartnerViewAs(navigation);
  const NAME = { student: L('a student', 'un élève'), teacher: L('a teacher', 'un enseignant'), parent: L('a parent', 'un parent') };
  return (
    <V c="rounded-2xl bg-surface-container-lowest border border-surface-container p-space-md gap-space-sm">
      <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
        {L('You are seeing the app as', 'Vous voyez l’application comme')} {NAME[role] || role}
      </T>
      <ViewAsButtons roles={['student', 'teacher', 'parent']} current={role} busy={look.busy} error={look.error} onPick={look.viewAs} />
      <P c="h-12 rounded-xl bg-primary flex-row items-center justify-center gap-2" onPress={() => look.viewAs('partner')} disabled={!!look.busy} accessibilityRole="button">
        <Ic n="handshake" s={20} c="on-primary" />
        <T c="font-label-lg text-label-lg text-on-primary" style={{ fontWeight: '700' }}>
          {look.busy === 'partner' ? L('Opening...', 'Ouverture...') : L('Back to my ambassador account', 'Retour à mon compte ambassadeur')}
        </T>
      </P>
    </V>
  );
}
