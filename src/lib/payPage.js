// "Pay now" in the Google Play app: the payment page (klass8.com/pay) opens in
// the phone's browser, already on this account, and everything about paying
// happens there (the plan, the number, the approval). The owner chose this on
// 2026-12-29 so that people who are not used to phones only have to tap.
// When they come back, the account is asked for a few times until it is open.
import { useCallback, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { post } from '../api/client';
import { useApp } from '../state/store';

let watching = null;
function refreshOnReturn(refresh) {
  watching?.();
  const until = Date.now() + 60 * 60_000;
  const timers = [];
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') return;
    timers.splice(0).forEach(clearTimeout);
    if (Date.now() > until) return watching?.();
    // the operator's confirmation can take a minute
    [500, 6000, 20_000, 60_000].forEach((ms) => timers.push(setTimeout(() => refresh().catch(() => {}), ms)));
  });
  watching = () => {
    timers.splice(0).forEach(clearTimeout);
    sub.remove();
    watching = null;
  };
}

// pay(forId): forId is the child a parent pays for (chosen first on the page).
export function usePayPage() {
  const { refreshMe } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const pay = useCallback(
    async (forId) => {
      setBusy(true);
      setError(null);
      try {
        const { url } = await post('/v1/billing/pay-link', typeof forId === 'string' ? { for: forId } : {});
        refreshOnReturn(refreshMe);
        await Linking.openURL(url);
        return true;
      } catch (e) {
        setError(e);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshMe]
  );
  return { pay, busy, error };
}
