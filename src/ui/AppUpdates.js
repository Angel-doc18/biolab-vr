// Keeping the phone app up to date, quietly.
// 1. Updates from the Klass8 server (expo-updates): the app checks when it
//    starts and downloads a new version in the background; it is used the next
//    time the app starts, or when the app comes back after at least ten minutes
//    away (so nobody is interrupted in the middle of something).
// 2. A new version on Google Play (one that needs the store, for new native
//    parts): a small notice with an Update button. Closing it hides it until
//    the next day; it comes back each day until the app is updated.
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useL } from '../i18n';
import { Ic, P, T, V } from './kit';

const PlayUpdate = Platform.OS === 'android' ? requireOptionalNativeModule('PlayUpdate') : null;
const PLAY_APP = 'market://details?id=com.klass8.app';
const PLAY_WEB = 'https://play.google.com/store/apps/details?id=com.klass8.app';
const HIDDEN_UNTIL = 'k8:playUpdateHiddenUntil';
const AWAY = 10 * 60 * 1000;

function useServerUpdates() {
  const awaySince = useRef(0);
  const lastCheck = useRef(Date.now());
  useEffect(() => {
    if (Platform.OS === 'web' || __DEV__) return undefined;
    let Updates = null;
    try {
      Updates = require('expo-updates');
    } catch {
      return undefined;
    }
    if (!Updates?.isEnabled) return undefined;
    const sub = AppState.addEventListener('change', async (s) => {
      if (s !== 'active') {
        awaySince.current = Date.now();
        return;
      }
      const away = awaySince.current && Date.now() - awaySince.current >= AWAY;
      // at most every half hour (the start of the app already checked)
      if (Date.now() - lastCheck.current < 30 * 60 * 1000) return;
      lastCheck.current = Date.now();
      try {
        const check = await Updates.checkForUpdateAsync();
        if (check.isAvailable) {
          const got = await Updates.fetchUpdateAsync();
          if (got.isNew && away) await Updates.reloadAsync();
        }
      } catch {
        // offline or the server is busy: the next start tries again
      }
    });
    return () => sub.remove();
  }, []);
}

export default function AppUpdates() {
  const L = useL();
  const [show, setShow] = useState(false);
  useServerUpdates();

  useEffect(() => {
    if (!PlayUpdate) return undefined;
    let stop = false;
    let last = 0;
    const ask = async () => {
      if (Date.now() - last < 6 * 60 * 60 * 1000) return;
      last = Date.now();
      try {
        const hidden = Number((await AsyncStorage.getItem(HIDDEN_UNTIL)) || 0);
        if (hidden > Date.now()) return;
        const r = await PlayUpdate.check();
        if (!stop && r?.available) setShow(true);
      } catch {
        // Google Play not reachable: nothing to show
      }
    };
    ask();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && ask());
    return () => {
      stop = true;
      sub.remove();
    };
  }, []);

  if (!show) return null;
  const close = () => {
    setShow(false);
    const tomorrow = new Date();
    tomorrow.setHours(24, 0, 0, 0);
    AsyncStorage.setItem(HIDDEN_UNTIL, String(tomorrow.getTime())).catch(() => {});
  };
  const update = () => {
    setShow(false);
    Linking.openURL(PLAY_APP).catch(() => Linking.openURL(PLAY_WEB).catch(() => {}));
  };
  return (
    <V style={{ position: 'absolute', left: 16, right: 16, bottom: 92, zIndex: 120 }}>
      <V c="flex-row items-center gap-2 p-space-sm pl-space-md rounded-xl bg-primary shadow-md">
        <Ic n="system_update" s={20} c="on-primary" />
        <T c="flex-1 font-body-sm text-body-sm text-on-primary">{L('A new version of Klass8 is on Google Play.', 'Une nouvelle version de Klass8 est sur Google Play.')}</T>
        <P c="px-3 h-9 rounded-lg items-center justify-center bg-surface-container-lowest" onPress={update} accessibilityRole="button">
          <T c="font-label-lg text-label-lg text-primary-container" style={{ fontWeight: '700' }}>
            {L('Update', 'Mettre à jour')}
          </T>
        </P>
        <P c="w-9 h-9 items-center justify-center" onPress={close} accessibilityRole="button" accessibilityLabel={L('Not now', 'Plus tard')} hitSlop={6}>
          <Ic n="close" s={20} c="on-primary" />
        </P>
      </V>
    </V>
  );
}
