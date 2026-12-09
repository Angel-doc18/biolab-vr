// "Download as PDF" under something the AI made (a marked answer, a solution):
// make() builds and shares the PDF; the button waits while it does.
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { C, Ic, P, T } from './kit';

export default function PdfButton({ label, make, onError, c = 'self-start' }) {
  const [busy, setBusy] = useState(false);
  const press = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await make();
    } catch (e) {
      onError?.(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <P c={`${c} flex-row items-center gap-1.5 py-1`} onPress={press} disabled={busy} accessibilityRole="button" accessibilityLabel={label}>
      {busy ? <ActivityIndicator size="small" color={C['primary-container']} /> : <Ic n="download" s={18} c="primary-container" />}
      <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
        {label}
      </T>
    </P>
  );
}
