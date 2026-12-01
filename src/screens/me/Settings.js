import { useEffect, useState } from 'react';
import { Linking, Modal, Platform } from 'react-native';
import { Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { Field, Toggle, passwordValid } from '../../ui/form';
import { del, get, post, setSession } from '../../api/client';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { studyTimeLabel } from '../../lib/studyTime';
import { phoneRemindersOn, setPhoneReminders } from '../../lib/reminders';

function Section({ title, children }) {
  return (
    <V c="bg-surface-container-lowest rounded-xl p-space-md shadow-sm gap-space-md">
      <T c="font-label-sm text-label-sm text-on-surface-variant">{title}</T>
      {children}
    </V>
  );
}

export default function Settings({ navigation }) {
  const { user, updateMe, logout, prefs } = useApp();
  const L = useL();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [pwOpen, setPwOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, showToast] = useToast();
  const [phoneOn, setPhoneOn] = useState(true);
  const [phoneBlocked, setPhoneBlocked] = useState(false);
  useEffect(() => {
    phoneRemindersOn().then(setPhoneOn);
  }, []);

  const saveProfile = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateMe({ name: name.trim(), ...(email.trim().toLowerCase() !== (user?.email || '') ? { email: email.trim().toLowerCase() || null } : {}) });
      showToast(L('Saved', 'Enregistré'));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <V c="flex-1">
      <Screen bg="bg-surface" keyboard header={<StackHeader title={L('Account and security', 'Compte et sécurité')} />}>
        <V c="pt-space-md pb-space-xl gap-space-md">
          <Section title={L('Profile', 'Profil')}>
            <Field label={L('Full name', 'Nom complet')} value={name} onChangeText={setName} maxLength={80} autoCapitalize="words" />
            <Field
              label={L('Email address', 'Adresse e-mail')}
              hint={L('Used to send you a code if you forget your password.', 'Pour vous envoyer un code si vous oubliez votre mot de passe.')}
              value={email}
              onChangeText={setEmail}
              placeholder="name@gmail.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              maxLength={254}
            />
            <V c="gap-1">
              <T c="font-label-md text-label-md text-on-surface">{L('Phone number', 'Téléphone')}</T>
              <V c="flex-row items-center justify-between h-[52px] px-4 rounded-xl bg-surface-container-low">
                <T c="font-body-md text-body-md text-on-surface">+{user?.phone}</T>
                {user?.phoneVerified ? (
                  <V c="flex-row items-center gap-1">
                    <Ic n="verified" s={16} c="secondary" />
                    <T c="font-label-sm text-label-sm text-secondary">{L('Verified', 'Vérifié')}</T>
                  </V>
                ) : (
                  <P onPress={() => navigation.navigate('Otp', { purpose: 'verify', phone: user?.phone, next: 'Main' })}>
                    <T c="font-label-md text-label-md text-primary">{L('Verify', 'Vérifier')}</T>
                  </P>
                )}
              </V>
            </V>
            {user?.role === 'student' && (
              <P c="flex-row items-center justify-between" onPress={() => navigation.navigate('SchoolKind', { flow: 'class' })}>
                <V>
                  <T c="font-label-lg text-label-lg text-on-surface">{L('Exam and class', 'Examen et classe')}</T>
                  <T c="font-body-sm text-body-sm text-on-surface-variant">
                    {user?.className} · June {user?.examYear}
                  </T>
                </V>
                <Ic n="chevron_right" c="outline" />
              </P>
            )}
            {user?.role !== 'parent' && (
              <P c="flex-row items-center justify-between" onPress={() => navigation.navigate('School', { fromSettings: true })}>
                <V c="flex-1">
                  <T c="font-label-lg text-label-lg text-on-surface">{L('School', 'École')}</T>
                  <T c="font-body-sm text-body-sm text-on-surface-variant" numberOfLines={1}>
                    {user?.schoolName || L('Not set', 'Non définie')}
                  </T>
                </V>
                <Ic n="chevron_right" c="outline" />
              </P>
            )}
          </Section>

          {user?.role === 'student' && (
            <Section title={L('Study plan', 'Plan d’étude')}>
              <P c="flex-row items-center justify-between" onPress={() => navigation.navigate('Grade', { flow: 'plan' })}>
                <V c="flex-1 pr-2">
                  <T c="font-label-lg text-label-lg text-on-surface">{L('Grade, time each day and reminder', 'Note, temps par jour et rappel')}</T>
                  <T c="font-body-sm text-body-sm text-on-surface-variant">
                    {L('Grade', 'Note')} {user?.targetGrade || 'A'} · {studyTimeLabel(user?.dailyMinutes || 60)} · {prefs.reminder === false ? L('no reminder', 'sans rappel') : `${L('reminder at', 'rappel à')} ${user?.reminderTime || '18:30'}`}
                  </T>
                </V>
                <Ic n="chevron_right" c="outline" />
              </P>
            </Section>
          )}
          <Section title={L('Notifications', 'Notifications')}>
            {Platform.OS !== 'web' && (
              <V c="flex-row items-center justify-between gap-space-sm">
                <V c="flex-1">
                  <T c="font-label-lg text-label-lg text-on-surface">{L('Reminders on this phone', 'Rappels sur ce téléphone')}</T>
                  <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 19 }}>
                    {phoneBlocked
                      ? L('Your phone blocks Klass8 notifications. Tap to open its settings and allow them.', 'Votre téléphone bloque les notifications de Klass8. Touchez pour ouvrir ses réglages et les autoriser.')
                      : user?.role === 'student'
                        ? L('Study time, work due, the GCE countdown and a nudge when you have not revised for a few days. They work offline.', 'Heure de révision, travail à rendre, compte à rebours du GCE et un rappel après quelques jours sans révision. Ils marchent hors ligne.')
                        : L('A weekly reminder and a nudge when you have not opened Klass8 for a few days. They work offline.', 'Un rappel chaque semaine et un autre après quelques jours sans ouvrir Klass8. Ils marchent hors ligne.')}
                  </T>
                </V>
                <Toggle
                  on={phoneOn && !phoneBlocked}
                  accessibilityLabel={L('Reminders on this phone', 'Rappels sur ce téléphone')}
                  onPress={async () => {
                    if (phoneBlocked) {
                      Linking.openSettings().catch(() => {});
                      return;
                    }
                    const r = await setPhoneReminders(!phoneOn, { user, lang: prefs.lang, dailyReminder: prefs.reminder !== false });
                    setPhoneOn(r === 'on');
                    setPhoneBlocked(r === 'blocked');
                    showToast(r === 'on' ? L('Reminders on', 'Rappels activés') : r === 'off' ? L('Reminders off', 'Rappels désactivés') : L('Allow notifications for Klass8 in your phone’s settings', 'Autorisez les notifications de Klass8 dans les réglages du téléphone'));
                  }}
                />
              </V>
            )}
            <V c="flex-row items-center justify-between gap-space-sm">
              <V c="flex-1">
                <T c="font-label-lg text-label-lg text-on-surface">{L('Reminder emails', 'Rappels par e-mail')}</T>
                <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 19 }}>
                  {user?.email
                    ? `${L('Unfinished work, exam countdown and a weekly summary, sent to', 'Travail non rendu, compte à rebours de l’examen et bilan de la semaine, envoyés à')} ${user.email}. ${L('Emails about payments and security always come.', 'Les e-mails sur les paiements et la sécurité arrivent toujours.')}`
                    : L('Add your email address above to get them.', 'Ajoutez votre adresse e-mail ci-dessus pour les recevoir.')}
                </T>
              </V>
              <Toggle
                on={user?.emailReminders !== false}
                accessibilityLabel={L('Reminder emails', 'Rappels par e-mail')}
                onPress={async () => {
                  const next = user?.emailReminders === false;
                  try {
                    await updateMe({ emailReminders: next });
                    showToast(next ? L('Reminder emails on', 'Rappels par e-mail activés') : L('Reminder emails off', 'Rappels par e-mail désactivés'));
                  } catch (e) {
                    setError(e);
                  }
                }}
              />
            </V>
          </Section>

          <ErrorNote error={error} />
          <Cta label={L('Save changes', 'Enregistrer')} icon="check" loading={busy} onPress={saveProfile} />

          <Section title={L('Security', 'Sécurité')}>
            <P c="flex-row items-center justify-between" onPress={() => setPwOpen(true)}>
              <V c="flex-row items-center gap-space-sm">
                <Ic n="password" s={22} c="primary" />
                <T c="font-label-lg text-label-lg text-on-surface">{L('Change password', 'Changer le mot de passe')}</T>
              </V>
              <Ic n="chevron_right" c="outline" />
            </P>
            <P
              c="flex-row items-center justify-between"
              onPress={async () => {
                try {
                  const r = await get('/v1/billing/payments');
                  setPayments(r.items);
                } catch (e) {
                  setError(e);
                }
              }}
            >
              <V c="flex-row items-center gap-space-sm">
                <Ic n="receipt_long" s={22} c="primary" />
                <T c="font-label-lg text-label-lg text-on-surface">{L('Payment history', 'Historique des paiements')}</T>
              </V>
              <Ic n="chevron_right" c="outline" />
            </P>
            {payments && (
              <V c="gap-2">
                {!payments.length && <T c="font-body-sm text-body-sm text-on-surface-variant">{L('No payments yet.', 'Aucun paiement.')}</T>}
                {payments.map((p) => (
                  <V key={p.id} c="flex-row items-center justify-between bg-surface-container-low rounded-lg p-2.5">
                    <V>
                      <T c="font-label-md text-label-md text-on-surface">
                        {p.plan === 'year' ? L('Platform charges, 1 year', 'Frais de plateforme, 1 an') : p.plan === 'month' ? L('Platform charges, 1 month', 'Frais de plateforme, 1 mois') : L('Pass', 'Pass')} · {p.amount} FCFA
                      </T>
                      <T c="font-body-sm text-body-sm text-on-surface-variant">
                        {new Date(p.createdAt).toLocaleDateString('en-GB')} · {p.reference}
                      </T>
                    </V>
                    <T c={`font-label-sm text-label-sm ${p.status === 'SUCCESSFUL' ? 'text-secondary' : p.status === 'PENDING' ? 'text-primary' : 'text-error'}`}>{p.status}</T>
                  </V>
                ))}
              </V>
            )}
            <P c="flex-row items-center justify-between" onPress={logout}>
              <V c="flex-row items-center gap-space-sm">
                <Ic n="logout" s={22} c="primary" />
                <T c="font-label-lg text-label-lg text-on-surface">{L('Sign out of this phone', 'Se déconnecter')}</T>
              </V>
            </P>
            <P c="flex-row items-center justify-between" onPress={() => setDelOpen(true)}>
              <V c="flex-row items-center gap-space-sm">
                <Ic n="delete_forever" s={22} c="error" />
                <T c="font-label-lg text-label-lg text-error">{L('Delete my account', 'Supprimer mon compte')}</T>
              </V>
            </P>
          </Section>
        </V>
      </Screen>
      {pwOpen && <PasswordSheet L={L} onClose={() => setPwOpen(false)} onDone={() => (setPwOpen(false), showToast(L('Password changed. Other devices were signed out.', 'Mot de passe changé.')))} />}
      {delOpen && <DeleteSheet L={L} onClose={() => setDelOpen(false)} />}
      {toast}
    </V>
  );
}

function PasswordSheet({ L, onClose, onDone }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async () => {
    if (!passwordValid(next)) return setError(L('Enter a new password.', 'Entrez un nouveau mot de passe.'));
    setBusy(true);
    setError(null);
    try {
      const r = await post('/v1/auth/password/change', { currentPassword: current, newPassword: next });
      await setSession(r);
      onDone();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <V c="flex-1 justify-end" style={{ backgroundColor: 'rgba(15,23,42,0.45)' }}>
        <V c="bg-surface-container-lowest rounded-t-3xl p-space-lg gap-space-sm">
          <T c="font-headline-md text-headline-md text-on-surface">{L('Change password', 'Changer le mot de passe')}</T>
          <Field label={L('Current password', 'Mot de passe actuel')} secure value={current} onChangeText={setCurrent} autoCapitalize="none" maxLength={128} />
          <Field label={L('New password', 'Nouveau mot de passe')} secure value={next} onChangeText={setNext} autoCapitalize="none" maxLength={128} />
          <ErrorNote error={error} />
          <Cta label={L('Change password', 'Changer')} icon="check" loading={busy} onPress={submit} />
          <P c="items-center py-2" onPress={onClose}>
            <T c="font-label-md text-label-md text-on-surface-variant">{L('Cancel', 'Annuler')}</T>
          </P>
        </V>
      </V>
    </Modal>
  );
}

function DeleteSheet({ L, onClose }) {
  const { logout } = useApp();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await del('/v1/me', { password: pw });
      await logout();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <V c="flex-1 justify-end" style={{ backgroundColor: 'rgba(15,23,42,0.45)' }}>
        <V c="bg-surface-container-lowest rounded-t-3xl p-space-lg gap-space-sm">
          <V c="w-12 h-12 rounded-xl bg-error-container items-center justify-center">
            <Ic n="warning" s={28} c="on-error-container" />
          </V>
          <T c="font-headline-md text-headline-md text-on-surface">{L('Delete your account?', 'Supprimer votre compte ?')}</T>
          <T c="font-body-md text-body-md text-on-surface-variant">
            {L('Your progress, notifications, class memberships and parent links will be removed from our servers. This cannot be undone. Platform charges already paid are not refunded.', 'Votre progression, vos notifications, classes et liens parent seront supprimés. Action irréversible.')}
          </T>
          <Input c="h-12 px-3 rounded-lg bg-surface-container-low text-body-md" placeholder={L('Enter your password to confirm', 'Mot de passe pour confirmer')} secureTextEntry value={pw} onChangeText={setPw} autoCapitalize="none" />
          <ErrorNote error={error} />
          <P c="h-12 rounded-xl bg-error items-center justify-center" onPress={submit} disabled={busy || !pw}>
            <T c="font-label-lg text-label-lg text-on-error">{busy ? L('Deleting...', 'Suppression...') : L('Delete permanently', 'Supprimer définitivement')}</T>
          </P>
          <P c="items-center py-2" onPress={onClose}>
            <T c="font-label-md text-label-md text-on-surface-variant">{L('Keep my account', 'Garder mon compte')}</T>
          </P>
        </V>
      </V>
    </Modal>
  );
}
