// Admin Studio: videos of the app for TikTok and YouTube, made on the server
// (in the demo school, never with real accounts). Owners (the founder and the
// CTO) use it and can allow other admins. Request a video, start it now or
// leave it for the night, watch and download what is ready.
import { useEffect, useState } from 'react';
import { Image, Linking, Platform } from 'react-native';
import { Bar, Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { Toggle } from '../../ui/form';
import { useL } from '../../i18n';
import { API_BASE } from '../../api/base';
import { del, get, post, put } from '../../api/adminClient';
import { Card, Loading, Section, ago, useAdminLoad } from './kit';

const LANGS = [
  ['en', 'English', 'Anglais'],
  ['fr', 'French', 'Français'],
];
const LENGTHS = [30, 45, 60, 90, 120, 180];
const lengthText = (s, L) => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60}` : `${s / 60} min`);
const FORMATS = [
  ['tiktok', 'TikTok and Shorts (9:16)', 'TikTok et Shorts (9:16)'],
  ['youtube', 'YouTube (16:9)', 'YouTube (16:9)'],
];

function ToggleRow({ label, value, onChange }) {
  return (
    <V c="flex-row items-center justify-between gap-space-md">
      <T c="flex-1 font-body-md text-body-md text-on-surface">{label}</T>
      <Toggle on={value} onPress={() => onChange(!value)} accessibilityLabel={label} />
    </V>
  );
}

function Pill({ on, label, onPress }) {
  return (
    <P c={`px-4 h-10 rounded-full items-center justify-center border ${on ? 'bg-primary border-primary' : 'bg-surface-container-lowest border-outline-variant'}`} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <T c={`font-label-lg text-label-lg ${on ? 'text-on-primary' : 'text-on-surface'}`}>{label}</T>
    </P>
  );
}

function statusText(j, L) {
  if (j.status === 'waiting') return j.runNow ? L('Starting soon', 'Démarre bientôt') : L('Waiting for tonight', 'En attente de la nuit');
  if (j.status === 'running') return L('Making it', 'En cours');
  if (j.status === 'ready') return L('Ready', 'Prête');
  if (j.status === 'failed') return L('Failed', 'Échec');
  if (j.status === 'cancelled') return L('Cancelled', 'Annulée');
  return L('Deleted', 'Supprimée');
}
const STAGES = { starting: ['Starting', 'Démarrage'], recording: ['Filming the app', 'Tournage de l’application'], voice: ['Recording the voice', 'Enregistrement de la voix'], sound: ['Mixing the sound', 'Mixage du son'], 'render tiktok': ['Making the TikTok version', 'Version TikTok'], 'render youtube': ['Making the YouTube version', 'Version YouTube'], done: ['Done', 'Terminé'] };

async function openFile(id, key, download, L, showToast) {
  try {
    const { url } = await get(`/v1/admin/studio/jobs/${id}/link?file=${encodeURIComponent(key)}`);
    const full = `${API_BASE}${url}${download ? '?download=1' : ''}`;
    if (Platform.OS === 'web') window.open(full, '_blank', 'noopener');
    else await Linking.openURL(full);
  } catch (e) {
    showToast(e?.message || L('Could not open the file.', 'Impossible d’ouvrir le fichier.'));
  }
}

function Thumb({ id, fileKey }) {
  const [uri, setUri] = useState(null);
  useEffect(() => {
    let live = true;
    get(`/v1/admin/studio/jobs/${id}/link?file=${fileKey}`)
      .then((r) => live && setUri(`${API_BASE}${r.url}`))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id, fileKey]);
  if (!uri) return null;
  return <Image source={{ uri }} style={{ width: '100%', aspectRatio: fileKey === 'youtubeThumb' ? 16 / 9 : 9 / 16, maxHeight: 260, borderRadius: 10, backgroundColor: '#02287B' }} resizeMode="contain" accessibilityLabel="Thumbnail" />;
}

function Job({ j, owner, L, act, showToast }) {
  const files = j.files || {};
  const has = (k) => Boolean(files[k]);
  return (
    <Card>
      <V c="gap-space-sm">
        <V c="flex-row items-start justify-between gap-space-sm">
          <V c="flex-1 min-w-0">
            <T c="font-headline-sm text-headline-sm text-on-surface">{j.title || j.topic}</T>
            {!!j.prompt && <T c="font-body-sm text-body-sm text-on-surface">“{j.prompt}”</T>}
            <T c="font-body-sm text-body-sm text-on-surface-variant">
              {j.lang === 'fr' ? L('French', 'Français') : L('English', 'Anglais')}, {(j.formats || []).map((f) => (f === 'tiktok' ? 'TikTok' : 'YouTube')).join(L(' and ', ' et '))}. {L('Asked by', 'Demandée par')} {j.requestedBy === 'planner' ? L('the daily plan', 'le plan du jour') : j.requestedBy}, {ago(j.createdAt, L)}.
            </T>
          </V>
          <T c={`font-label-md text-label-md ${j.status === 'ready' ? 'text-secondary' : j.status === 'failed' ? 'text-error' : 'text-primary-container'}`}>{statusText(j, L)}</T>
        </V>
        {j.status === 'running' && (
          <V c="gap-1">
            <T c="font-body-sm text-body-sm text-on-surface-variant">{L(...(STAGES[j.stage] || [j.stage, j.stage]))}, {j.progress || 0}%</T>
            <Bar pct={j.progress || 0} />
          </V>
        )}
        {!!j.note && j.status === 'waiting' && <T c="font-body-sm text-body-sm text-on-surface-variant">{j.note}</T>}
        {j.status === 'failed' && <T c="font-body-sm text-body-sm text-error">{j.error}</T>}
        {j.status === 'ready' && (
          <V c="gap-space-sm">
            {has('youtubeThumb') ? <Thumb id={j.id} fileKey="youtubeThumb" /> : has('tiktokThumb') ? <Thumb id={j.id} fileKey="tiktokThumb" /> : null}
            <T c="font-body-sm text-body-sm text-on-surface-variant">
              {j.report?.seconds ? `${Math.round(j.report.seconds)} s. ` : ''}
              {j.keep ? L('Kept for good.', 'Gardée pour toujours.') : L(`Kept ${j.daysLeft} more days.`, `Gardée encore ${j.daysLeft} jours.`)}
            </T>
            <V c="flex-row flex-wrap gap-space-sm">
              {has('tiktok') && <Pill label={L('Play TikTok', 'Voir TikTok')} onPress={() => openFile(j.id, 'tiktok', false, L, showToast)} />}
              {has('youtube') && <Pill label={L('Play YouTube', 'Voir YouTube')} onPress={() => openFile(j.id, 'youtube', false, L, showToast)} />}
            </V>
            <V c="flex-row flex-wrap gap-space-sm">
              {[
                ['tiktok', L('TikTok video', 'Vidéo TikTok')],
                ['youtube', L('YouTube video', 'Vidéo YouTube')],
                ['tiktokThumb', L('TikTok cover', 'Couverture TikTok')],
                ['youtubeThumb', L('YouTube thumbnail', 'Miniature YouTube')],
                ['srt', L('Captions (.srt)', 'Sous-titres (.srt)')],
                ['notes', L('Notes and description', 'Notes et description')],
              ]
                .filter(([k]) => has(k))
                .map(([k, label]) => (
                  <P key={k} c="flex-row items-center gap-1 px-3 h-9 rounded-lg bg-surface-container-low" onPress={() => openFile(j.id, k, true, L, showToast)} accessibilityRole="button">
                    <Ic n="download" s={18} c="primary-container" />
                    <T c="font-label-md text-label-md text-primary-container">{label}</T>
                  </P>
                ))}
            </V>
          </V>
        )}
        <V c="flex-row flex-wrap gap-space-sm">
          {j.status === 'waiting' && owner && !j.runNow && <Pill label={L('Start now', 'Démarrer maintenant')} onPress={() => act('now', j)} />}
          {j.status === 'waiting' && <Pill label={L('Cancel', 'Annuler')} onPress={() => act('cancel', j)} />}
          {j.status === 'ready' && owner && <Pill on={j.keep} label={j.keep ? L('Kept for good', 'Gardée pour toujours') : L('Keep for good', 'Garder pour toujours')} onPress={() => act('keep', j)} />}
          {['ready', 'failed', 'cancelled'].includes(j.status) && <Pill label={L('Delete', 'Supprimer')} onPress={() => act('delete', j)} />}
        </V>
      </V>
    </Card>
  );
}

// The videos page of the public website (klass8.com/videos): the counts, hiding
// a video, and removing comments that should not be there.
function PublicVideos({ owner, L, showToast }) {
  const { data, error, reload } = useAdminLoad('/v1/admin/videos');
  const [sure, setSure] = useState(null);
  const remove = async (c) => {
    if (sure !== c.id) {
      setSure(c.id);
      showToast(L('Tap Delete again to delete this comment.', 'Touchez encore Supprimer pour effacer ce commentaire.'));
      return;
    }
    try {
      await del(`/v1/admin/videos/comments/${c.id}`);
      setSure(null);
      reload();
    } catch (e) {
      showToast(e?.message || L('That did not work.', 'Cela n’a pas marché.'));
    }
  };
  const hide = async (v) => {
    try {
      await put(`/v1/admin/videos/${v.slug}`, { hidden: !v.hidden });
      reload();
    } catch (e) {
      showToast(e?.message || L('That did not work.', 'Cela n’a pas marché.'));
    }
  };
  const n = (x) => Number(x || 0).toLocaleString('en-GB');
  return (
    <Section title={L('On the website (klass8.com/videos)', 'Sur le site (klass8.com/videos)')}>
      <V c="gap-space-md">
        <ErrorNote error={error} />
        {!!data && !data.videos.length && (
          <T c="font-body-md text-body-md text-on-surface-variant">
            {L('No video on the website yet. The walkthroughs are added there by themselves when they are ready.', 'Pas encore de vidéo sur le site. Les visites guidées y sont ajoutées toutes seules quand elles sont prêtes.')}
          </T>
        )}
        {(data?.videos || []).map((v) => (
          <Card key={v.slug}>
            <V c="gap-space-xs">
              <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                {v.title}
              </T>
              <T c="font-body-sm text-body-sm text-on-surface-variant">
                {`${n(v.views)} ${L('views', 'vues')}, ${n(v.likes)} ${L('likes', 'j’aime')}, ${n(v.downloads)} ${L('downloads', 'téléchargements')}, ${n(v.comments)} ${L('comments', 'commentaires')}`}
                {v.hidden ? `. ${L('Hidden from the website.', 'Masquée sur le site.')}` : ''}
              </T>
              <V c="flex-row flex-wrap gap-space-sm">
                <Pill on={false} label={L('Open on the website', 'Ouvrir sur le site')} onPress={() => Linking.openURL(`https://klass8.com/videos#${v.slug}`)} />
                {owner && <Pill on={v.hidden} label={v.hidden ? L('Show it again', 'La remontrer') : L('Hide it', 'La masquer')} onPress={() => hide(v)} />}
              </V>
            </V>
          </Card>
        ))}
        {!!data?.comments?.length && (
          <Card>
            <V c="gap-space-sm">
              <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                {L('Latest comments', 'Derniers commentaires')}
              </T>
              {data.comments.map((c) => (
                <V key={c.id} c="gap-1 border-t border-surface-container pt-space-sm">
                  <T c="font-body-sm text-body-sm text-on-surface-variant">{`${c.name}, ${ago(c.at, L)}, ${c.title}`}</T>
                  <T c="font-body-md text-body-md text-on-surface">{c.body}</T>
                  <P c="self-start py-1" onPress={() => remove(c)} accessibilityRole="button">
                    <T c="font-label-md text-label-md text-error">{sure === c.id ? L('Tap again to delete', 'Touchez encore pour supprimer') : L('Delete', 'Supprimer')}</T>
                  </P>
                </V>
              ))}
            </V>
          </Card>
        )}
      </V>
    </Section>
  );
}

export default function AdminStudio() {
  const L = useL();
  const { data: d, error, busy, reload } = useAdminLoad('/v1/admin/studio');
  const [toast, showToast] = useToast();
  const [topic, setTopic] = useState(null);
  const [lang, setLang] = useState('en');
  const [formats, setFormats] = useState(['tiktok', 'youtube']);
  const [now, setNow] = useState(false);
  const [mode, setMode] = useState('list'); // 'list' | 'describe'
  const [prompt, setPrompt] = useState('');
  const [kind, setKind] = useState('commercial');
  const [seconds, setSeconds] = useState(60);
  const [keepIt, setKeepIt] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState(null);

  // while a video is being made, the list refreshes itself
  useEffect(() => {
    if (!d?.jobs?.some((j) => j.status === 'running' || (j.status === 'waiting' && j.runNow))) return undefined;
    const t = setInterval(reload, 15000);
    return () => clearInterval(t);
  }, [d, reload]);

  const request = async () => {
    setSending(true);
    try {
      const ask = mode === 'describe' ? { prompt: prompt.trim(), kind, duration: seconds } : { topic: topic || d.catalogue[0]?.id };
      await post('/v1/admin/studio/jobs', { ...ask, lang, formats, runNow: now, keep: keepIt });
      if (mode === 'describe') setPrompt('');
      showToast(now ? L('Requested. It starts within a minute.', 'Demandée. Elle démarre dans une minute.') : L('Requested. It will be made tonight.', 'Demandée. Elle sera faite cette nuit.'));
      reload();
    } catch (e) {
      showToast(e?.message || L('Could not request the video.', 'Impossible de demander la vidéo.'));
    } finally {
      setSending(false);
    }
  };
  const act = async (what, j) => {
    if (what === 'delete' && confirm !== j.id) {
      setConfirm(j.id);
      showToast(L('Tap Delete again to delete this video and its files.', 'Touchez encore Supprimer pour effacer cette vidéo et ses fichiers.'));
      return;
    }
    try {
      if (what === 'now') await post(`/v1/admin/studio/jobs/${j.id}/now`);
      if (what === 'cancel') await post(`/v1/admin/studio/jobs/${j.id}/cancel`);
      if (what === 'delete') await del(`/v1/admin/studio/jobs/${j.id}`);
      if (what === 'keep') await put(`/v1/admin/studio/jobs/${j.id}/keep`, { keep: !j.keep });
      setConfirm(null);
      reload();
    } catch (e) {
      showToast(e?.message || L('That did not work.', 'Cela n’a pas marché.'));
    }
  };
  const saveSettings = async (change) => {
    try {
      await put('/v1/admin/studio/settings', change);
      reload();
    } catch (e) {
      showToast(e?.message || L('Could not save.', 'Impossible d’enregistrer.'));
    }
  };
  const grant = async (a) => {
    try {
      await put('/v1/admin/studio/grants', { adminId: a.id, on: !a.granted });
      reload();
    } catch (e) {
      showToast(e?.message || L('Could not save.', 'Impossible d’enregistrer.'));
    }
  };

  const shown = (d?.jobs || []).filter((j) => j.status !== 'deleted');
  const win = d?.settings?.window || [22, 4];
  return (
    <V c="flex-1">
      <Screen header={<StackHeader title={L('Video Studio', 'Studio vidéo')} avatar={false} />}>
        <V c="gap-space-lg pt-space-md pb-space-xl">
          <T c="font-body-md text-body-md text-on-surface-variant">
            {L(
              `Videos of the app for TikTok and YouTube, filmed in the demo school (never real accounts). They are made on the server between ${win[0]}:00 and ${win[1]}:00 UTC, or now if you start them. One video takes ${d?.estimate?.en || '45 to 75 minutes'}.`,
              `Des vidéos de l’application pour TikTok et YouTube, filmées dans l’école de démonstration (jamais de vrais comptes). Elles sont faites sur le serveur entre ${win[0]} h et ${win[1]} h UTC, ou tout de suite si vous les démarrez. Une vidéo prend ${d?.estimate?.fr || '45 à 75 minutes'}.`
            )}
          </T>
          <ErrorNote error={error} />
          {busy && !d && <Loading />}
          {!!d && !d.installed && <T c="font-body-md text-body-md text-error">{L('The Studio is not installed on the server yet.', 'Le Studio n’est pas encore installé sur le serveur.')}</T>}
          {!!d?.installed && (
            <>
              <Section title={L('Request a video', 'Demander une vidéo')}>
                <Card>
                  <V c="gap-space-md">
                    <V c="flex-row flex-wrap gap-space-sm">
                      <Pill on={mode === 'list'} label={L('From the list', 'Dans la liste')} onPress={() => setMode('list')} />
                      <Pill on={mode === 'describe'} label={L('Describe it', 'La décrire')} onPress={() => setMode('describe')} />
                    </V>
                    {mode === 'list' ? (
                      <V c="flex-row flex-wrap gap-space-sm">
                        {(d.catalogue || []).map((t) => (
                          <Pill key={t.id} on={(topic || d.catalogue[0]?.id) === t.id} label={t.title?.[lang] || t.id} onPress={() => setTopic(t.id)} />
                        ))}
                      </V>
                    ) : (
                      <V c="gap-space-sm">
                        <T c="font-body-sm text-body-sm text-on-surface-variant">
                          {L(
                            'Say what the video should focus on, for example: "for parents: following a child’s revision and the weekly report". It shows only what the app really does, filmed in the demo school.',
                            'Dites sur quoi la vidéo doit porter, par exemple : « pour les parents : suivre les révisions de l’enfant et le rapport de la semaine ». Elle montre seulement ce que l’application fait vraiment, filmé dans l’école de démonstration.'
                          )}
                        </T>
                        <Input c="min-h-[96px] rounded-xl border border-outline-variant px-3 py-2 font-body-md text-body-md text-on-surface" value={prompt} onChangeText={setPrompt} multiline maxLength={600} placeholder={L('What should the video show?', 'Que doit montrer la vidéo ?')} accessibilityLabel={L('What should the video show?', 'Que doit montrer la vidéo ?')} />
                        <V c="flex-row flex-wrap gap-space-sm">
                          <Pill on={kind === 'commercial'} label={L('Commercial', 'Publicité')} onPress={() => setKind('commercial')} />
                          <Pill on={kind === 'tutorial'} label={L('Tutorial', 'Tutoriel')} onPress={() => setKind('tutorial')} />
                        </V>
                        {kind === 'commercial' && (
                          <V c="flex-row flex-wrap gap-space-sm">
                            {LENGTHS.map((s) => (
                              <Pill key={s} on={seconds === s} label={lengthText(s, L)} onPress={() => setSeconds(s)} />
                            ))}
                          </V>
                        )}
                      </V>
                    )}
                    <V c="flex-row flex-wrap gap-space-sm">
                      {LANGS.map(([k, en, fr]) => (
                        <Pill key={k} on={lang === k} label={L(en, fr)} onPress={() => setLang(k)} />
                      ))}
                    </V>
                    <V c="flex-row flex-wrap gap-space-sm">
                      {FORMATS.map(([k, en, fr]) => (
                        <Pill key={k} on={formats.includes(k)} label={L(en, fr)} onPress={() => setFormats((f) => (f.includes(k) ? f.filter((x) => x !== k) : [...f, k]))} />
                      ))}
                    </V>
                    {d.owner && <ToggleRow label={L('Start now (do not wait for tonight)', 'Démarrer maintenant (sans attendre la nuit)')} value={now} onChange={setNow} />}
                    {d.owner && <ToggleRow label={L('Keep it for good (never deleted)', 'La garder pour toujours (jamais supprimée)')} value={keepIt} onChange={setKeepIt} />}
                    <Cta label={L('Request the video', 'Demander la vidéo')} icon="movie" onPress={request} loading={sending} disabled={!formats.length || (mode === 'describe' && prompt.trim().length < 8)} />
                  </V>
                </Card>
              </Section>
              <Section title={L('Videos', 'Vidéos')}>
                <V c="gap-space-md">
                  {!shown.length && <T c="font-body-md text-body-md text-on-surface-variant">{L('No videos yet. Request one above.', 'Pas encore de vidéo. Demandez-en une ci-dessus.')}</T>}
                  {shown.map((j) => (
                    <Job key={j.id} j={j} owner={d.owner} L={L} act={act} showToast={showToast} />
                  ))}
                </V>
              </Section>
              <PublicVideos owner={d.owner} L={L} showToast={showToast} />
              {d.owner && (
                <Section title={L('Settings', 'Réglages')}>
                  <Card>
                    <V c="gap-space-md">
                      <ToggleRow label={L('Make one tutorial video every night', 'Faire un tutoriel chaque nuit')} value={d.settings.daily !== false} onChange={(v) => saveSettings({ daily: v })} />
                      <V c="gap-space-xs">
                        <T c="font-label-lg text-label-lg text-on-surface">{L('Night window (UTC)', 'Plage de nuit (UTC)')}</T>
                        <V c="flex-row flex-wrap gap-space-sm">
                          {[
                            [22, 4],
                            [21, 5],
                            [23, 5],
                            [0, 6],
                          ].map((w) => (
                            <Pill key={w.join('-')} on={win[0] === w[0] && win[1] === w[1]} label={`${w[0]}:00 to ${w[1]}:00`} onPress={() => saveSettings({ window: w })} />
                          ))}
                        </V>
                      </V>
                      <V c="gap-space-xs">
                        <T c="font-label-lg text-label-lg text-on-surface">{L('Language of the nightly video', 'Langue de la vidéo de la nuit')}</T>
                        <V c="flex-row gap-space-sm">
                          {LANGS.map(([k, en, fr]) => (
                            <Pill key={k} on={(d.settings.lang || 'en') === k} label={L(en, fr)} onPress={() => saveSettings({ lang: k })} />
                          ))}
                        </V>
                      </V>
                      {!!d.admins?.length && (
                        <V c="gap-space-xs">
                          <T c="font-label-lg text-label-lg text-on-surface">{L('Other admins who may use the Studio', 'Autres admins autorisés')}</T>
                          {d.admins.map((a) => (
                            <Toggle key={a.id} label={a.name} value={a.granted} onChange={() => grant(a)} />
                          ))}
                        </V>
                      )}
                    </V>
                  </Card>
                </Section>
              )}
            </>
          )}
        </V>
      </Screen>
      {toast}
    </V>
  );
}
