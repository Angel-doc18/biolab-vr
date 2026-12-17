// A past paper read in the app. Klass8's GCE papers are their printed pages,
// one under the other, with the klass8.com watermark already in every page
// (only on the paper, never over the print). Other papers are laid out exactly
// as the GCE prints them. Nothing can be downloaded, copied, saved or printed,
// and on a phone screenshots and screen recordings of it come out black.
import { useNoCapture } from '../../lib/noCapture';
import { createElement, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Ic, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { openDocument, openPaper } from '../../lib/pastPapers';
import { gceViewHtml } from '../../lib/testPaperHtml';
import { subjectName } from '../../data/subjects';

const WebView = Platform.OS === 'web' ? null : require('react-native-webview').WebView;

// "History Paper 1, 2020" / "History Paper 1, Littoral Mock 2025"
// a collection of several years is named by its years ("Economics Paper 2, 2009 to 2024")
export const paperName = (p, lang, L) => {
  const span = String(p.note || '').match(/from (\d{4}) to (\d{4})/);
  return `${subjectName(p.subject, lang)} ${L('Paper', 'Épreuve')} ${p.paper}, ${span ? `${span[1]} ${L('to', 'à')} ${span[2]}` : `${p.session ? `${p.session} ` : ''}${p.year}`}`;
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The pages, one under the other on a light desk, a page counter at the bottom.
// Pages are pictures that cannot be pressed, dragged or selected, so there is
// nothing to save; printing shows nothing.
// guard (web only; the apps block capture in the system itself): a web page
// cannot stop the system's own screenshot tools, so the pages are hidden the
// moment one is reached for (the Windows or Command key that starts every
// screenshot shortcut, Print Screen) and whenever Klass8 is not the window in
// front, so a capture shows blank sheets.
function documentHtml(pages, label, guard = null) {
  const sheets = pages
    .map(
      (p, i) =>
        `<div class="sheet" data-n="${p.n}" style="aspect-ratio:${p.w}/${p.h}"><div class="wait">${esc(label)} ${p.n}</div><img src="${esc(p.src)}" width="${p.w}" height="${p.h}" alt="" draggable="false" decoding="async" loading="${i < 2 ? 'eager' : 'lazy'}"></div>`
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=5, user-scalable=yes">
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#e9edf4;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
body{padding:12px 10px 76px;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.sheet{position:relative;max-width:880px;margin:0 auto 14px;background:#fff;border-radius:6px;overflow:hidden;box-shadow:0 1px 2px rgba(2,40,123,.10),0 10px 26px rgba(2,40,123,.08)}
.sheet img{position:relative;z-index:1;display:block;width:100%;height:auto;pointer-events:none;-webkit-user-drag:none}
.sheet::after{content:"";position:absolute;inset:0;z-index:2}
.wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#97a1b3;font-size:13px;font-weight:600}
.count{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:3;padding:7px 15px;border-radius:999px;background:rgba(2,40,123,.92);color:#fff;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;box-shadow:0 4px 14px rgba(2,40,123,.25)}
.count[hidden]{display:none}
@media print{html,body{display:none!important}}
body.shield .sheet img{visibility:hidden}
.hide{display:none;position:fixed;left:50%;top:42%;transform:translate(-50%,-50%);z-index:4;width:min(320px,84vw);padding:16px 18px;border-radius:14px;background:#fff;color:#0f1d3a;text-align:center;font-size:14px;line-height:1.45;box-shadow:0 10px 30px rgba(2,40,123,.18)}
.hide b{display:block;font-size:15px;margin-bottom:4px}
body.shield .hide{display:block}
</style></head><body>
${sheets}
${guard ? `<div class="hide" role="status"><b>${esc(guard.title)}</b>${esc(guard.body)}</div>` : ''}
<div class="count" id="count"${pages.length > 1 ? '' : ' hidden'}>1 / ${pages.length}</div>
<script>
(function(){
  var stop=function(e){e.preventDefault();return false;};
  ['contextmenu','dragstart','copy','cut','selectstart'].forEach(function(t){document.addEventListener(t,stop,true);});
  document.addEventListener('keydown',function(e){var k=(e.key||'').toLowerCase();if((e.ctrlKey||e.metaKey)&&(k==='s'||k==='p'||k==='c')){e.preventDefault();}},true);
  ${guard ? `(function(){
    var held=false,t=null,dead=false;
    var cover=function(on){if(!dead&&document.body)document.body.classList.toggle('shield',on);};
    var front=function(){try{return top.document.hasFocus()&&!top.document.hidden;}catch(e){return document.hasFocus()&&!document.hidden;}};
    var check=function(){if(!held)cover(!front());};
    var keys=function(e){var k=e.key||'';
      if(k==='Meta'||k==='OS'||k==='PrintScreen'||e.metaKey||(e.shiftKey&&e.ctrlKey)){held=true;cover(true);clearTimeout(t);t=setTimeout(function(){held=false;check();},1800);}
      if(k==='PrintScreen'&&navigator.clipboard){navigator.clipboard.writeText('GCE papers on Klass8 cannot be copied.').catch(function(){});}};
    var docs=[document];try{if(top.document!==document)docs.push(top.document);}catch(e){}
    docs.forEach(function(d){d.addEventListener('keydown',keys,true);d.addEventListener('keyup',keys,true);d.addEventListener('visibilitychange',check);});
    var tops=[window];try{if(top!==window)tops.push(top);}catch(e){}
    tops.forEach(function(w){w.addEventListener('blur',check);w.addEventListener('focus',check);});
    var poll=setInterval(check,250);
    window.addEventListener('pagehide',function(){dead=true;clearInterval(poll);
      docs.forEach(function(d){d.removeEventListener('keydown',keys,true);d.removeEventListener('keyup',keys,true);d.removeEventListener('visibilitychange',check);});
      tops.forEach(function(w){w.removeEventListener('blur',check);w.removeEventListener('focus',check);});});
    check();
  })();` : ''}
  var total=${pages.length},el=document.getElementById('count'),seen={};
  if(!('IntersectionObserver' in window)||total<2)return;
  var io=new IntersectionObserver(function(es){es.forEach(function(e){seen[e.target.getAttribute('data-n')]=e.intersectionRatio;});
    var best=1,r=-1;for(var n in seen){if(seen[n]>r){r=seen[n];best=n;}}el.textContent=best+' / '+total;},{threshold:[0,.25,.5,.75,1]});
  document.querySelectorAll('.sheet').forEach(function(s){io.observe(s);});
})();
</script>
</body></html>`;
}

export default function PastRead({ navigation, route }) {
  useNoCapture();
  const { id, version, doc } = route.params || {};
  const { prefs, pro } = useApp();
  const L = useL();
  const [view, setView] = useState(null); // { paper, pages } for a printed paper, { pack } otherwise
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    (doc ? openDocument(id) : openPaper(id, version).then((pack) => ({ pack }))).then(
      (v) => live && setView(v),
      (e) => live && setError(e)
    );
    return () => {
      live = false;
    };
  }, [id, version, doc, attempt]);

  // made once per paper, so the reader never reloads while it is open
  const html = useMemo(() => {
    if (!view) return '';
    if (view.pages)
      return documentHtml(
        view.pages,
        L('Page', 'Page'),
        Platform.OS === 'web'
          ? {
              title: L('Paper hidden', 'Épreuve masquée'),
              body: L('GCE papers are hidden while Klass8 is not in front and cannot be captured. Come back to the paper to read it.', 'Les épreuves du GCE sont masquées quand Klass8 n’est pas au premier plan et ne peuvent pas être capturées. Revenez sur l’épreuve pour la lire.'),
            }
          : null
      );
    return gceViewHtml(view.pack, subjectName(view.pack.subject, 'en'));
  }, [view]);
  const source = useMemo(() => ({ html }), [html]);
  const paper = view?.paper || view?.pack;
  const title = paper ? paperName(paper, prefs.lang, L) : route.params?.title || L('Past paper', 'Épreuve');

  return (
    <Screen
      scroll={false}
      pad=""
      header={<StackHeader title={title} titleLines={2} avatar={false} />}
      footer={
        // a GCE paper whose answers are ready: one tap to sit it, see its
        // solutions on the board or take the answers as a PDF (full access)
        view?.paper?.solutions?.done && view.paper.solutions.ready ? (
          <P
            c="mx-margin my-2 h-12 px-space-md rounded-xl bg-primary flex-row items-center gap-space-sm"
            onPress={() => (pro ? navigation.navigate('PastPaper', { id: view.paper.id, version: view.paper.version, title, doc: true }) : navigation.navigate('Paywall'))}
            accessibilityRole="button"
          >
            <Ic n="fact_check" s={22} c="on-primary" />
            <T c="flex-1 font-label-lg text-label-lg text-on-primary" style={{ fontWeight: '700' }} numberOfLines={1}>
              {L('Answers and solutions', 'Réponses et solutions')}
            </T>
            <T c="font-label-md text-label-md text-on-primary">{pro ? L('Sit it, solve it', 'Composer, résoudre') : L('Full access', 'Accès complet')}</T>
            <Ic n="chevron_right" s={20} c="on-primary" />
          </P>
        ) : null
      }
    >
      {error ? (
        <V c="flex-1 items-center justify-center gap-space-md px-space-lg">
          <ErrorNote error={error} />
          <Cta variant="soft" icon={null} lead="refresh" h="h-11" label={L('Try again', 'Réessayer')} onPress={() => setAttempt((n) => n + 1)} />
        </V>
      ) : !view ? (
        <V c="flex-1 items-center justify-center gap-space-sm">
          <ActivityIndicator />
          <T c="font-body-md text-body-md text-on-surface-variant">{L('Opening the paper...', 'Ouverture de l’épreuve...')}</T>
        </V>
      ) : Platform.OS === 'web' ? (
        // the printed pages' frame runs its page counter and holds only what this screen wrote
        createElement('iframe', { srcDoc: html, title, sandbox: view.pages ? 'allow-scripts allow-same-origin' : '', style: { flex: 1, border: 0, width: '100%', height: '100%', background: '#e9edf4' } })
      ) : (
        <View style={{ flex: 1 }}>
          <WebView
            source={source}
            originWhitelist={['about:*']}
            javaScriptEnabled={Boolean(view.pages)}
            textInteractionEnabled={false}
            allowsLinkPreview={false}
            setSupportMultipleWindows={false}
            allowFileAccess={false}
            saveFormDataDisabled
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            style={{ flex: 1, backgroundColor: '#e9edf4' }}
          />
        </View>
      )}
    </Screen>
  );
}
