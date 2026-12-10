// A past paper read in the app, laid out exactly as the GCE prints it, with
// Klass8's watermark across every page. It cannot be downloaded, copied
// (text cannot be selected) or captured (screenshots are blocked).
import { usePreventScreenCapture } from 'expo-screen-capture';
import { createElement, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { V } from '../../ui/kit';
import { ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { useL } from '../../i18n';
import { openPaper } from '../../lib/pastPapers';
import { gceViewHtml } from '../../lib/testPaperHtml';
import { subjectName } from '../../data/subjects';

const WebView = Platform.OS === 'web' ? null : require('react-native-webview').WebView;

export default function PastRead({ route }) {
  usePreventScreenCapture();
  const { id, version } = route.params || {};
  const L = useL();
  const [pack, setPack] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    openPaper(id, version).then((p) => live && setPack(p), (e) => live && setError(e));
    return () => {
      live = false;
    };
  }, [id, version]);

  const html = useMemo(() => (pack ? gceViewHtml(pack, subjectName(pack.subject, 'en')) : ''), [pack]);

  return (
    <Screen scroll={false} pad="" header={<StackHeader title={pack?.title || L('Past paper', 'Épreuve')} avatar={false} />}>
      <ErrorNote error={error} />
      {!pack ? (
        <V c="flex-1 items-center justify-center">{!error && <ActivityIndicator />}</V>
      ) : Platform.OS === 'web' ? (
        createElement('iframe', { srcDoc: html, title: pack.title, sandbox: '', style: { flex: 1, border: 0, width: '100%', height: '100%', background: '#fff' } })
      ) : (
        <View style={{ flex: 1 }}>
          <WebView
            source={{ html }}
            originWhitelist={['about:*']}
            javaScriptEnabled={false}
            textInteractionEnabled={false}
            allowsLinkPreview={false}
            setSupportMultipleWindows={false}
            style={{ flex: 1, backgroundColor: '#fff' }}
          />
        </View>
      )}
    </Screen>
  );
}
