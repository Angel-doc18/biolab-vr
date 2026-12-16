// A past paper read in the app. Klass8's GCE papers are their printed pages,
// one under the other, with the klass8.com watermark already in every page
// (only on the paper, never over the print). Other papers are laid out exactly
// as the GCE prints them. Nothing can be downloaded, copied, saved or printed,
// and on a phone screenshots and screen recordings of it come out black.
import { usePreventScreenCapture } from 'expo-screen-capture';
import { createElement, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { T, V } from '../../ui/kit';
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
function documentHtml(pages, label) {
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
</style></head><body>
${sheets}
<div class="count" id="count"${pages.length > 1 ? '' : ' hidden'}>1 / ${pages.length}</div>
<script>
(function(){
  var stop=function(e){e.preventDefault();return false;};
  ['contextmenu','dragstart','copy','cut','selectstart'].forEach(function(t){document.addEventListener(t,stop,true);});
  document.addEventListener('keydown',function(e){var k=(e.key||'').toLowerCase();if((e.ctrlKey||e.metaKey)&&(k==='s'||k==='p'||k==='c')){e.preventDefault();}},true);
  var total=${pages.length},el=document.getElementById('count'),seen={};
  if(!('IntersectionObserver' in window)||total<2)return;
  var io=new IntersectionObserver(function(es){es.forEach(function(e){seen[e.target.getAttribute('data-n')]=e.intersectionRatio;});
    var best=1,r=-1;for(var n in seen){if(seen[n]>r){r=seen[n];best=n;}}el.textContent=best+' / '+total;},{threshold:[0,.25,.5,.75,1]});
  document.querySelectorAll('.sheet').forEach(function(s){io.observe(s);});
})();
</script>
</body></html>`;
}

export default function PastRead({ route }) {
  usePreventScreenCapture();
  const { id, version, doc } = route.params || {};
  const { prefs } = useApp();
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
    if (view.pages) return documentHtml(view.pages, 'Page');
    return gceViewHtml(view.pack, subjectName(view.pack.subject, 'en'));
  }, [view]);
  const source = useMemo(() => ({ html }), [html]);
  const paper = view?.paper || view?.pack;
  const title = paper ? paperName(paper, prefs.lang, L) : route.params?.title || L('Past paper', 'Épreuve');

  return (
    <Screen scroll={false} pad="" header={<StackHeader title={title} titleLines={2} avatar={false} />}>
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
