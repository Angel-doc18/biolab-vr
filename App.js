import { useEffect } from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans';
import { AppProvider, useApp } from './src/state/store';
import { LangContext } from './src/i18n';
import AppNavigator from './src/navigation/AppNavigator';
import { OfflineBanner } from './src/ui/Offline';
import WebUpdate from './src/ui/WebUpdate';
import InstallApp from './src/ui/InstallApp';
import AppUpdates from './src/ui/AppUpdates';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Development only: ?gallery in the web preview shows every labelled diagram,
// and ?model3d=<topic id> opens a topic's 3D model screen.
const DEV_WEB = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined';
const GALLERY = DEV_WEB && window.location.search.includes('gallery');
const MODEL_PREVIEW = DEV_WEB && window.location.search.includes('model3d');
// Test builds only: the Android 3D check (EXPO_PUBLIC_DIAG_3D=1) opens the 3D views with no sign-in.
const DIAG_3D = process.env.EXPO_PUBLIC_DIAG_3D === '1';

function Root() {
  const { prefs } = useApp();
  if (GALLERY) {
    const DiagramGallery = require('./src/dev/DiagramGallery').default;
    return <DiagramGallery />;
  }
  if (DIAG_3D) {
    const Diag3D = require('./src/dev/Diag3D').default;
    return (
      <LangContext.Provider value={prefs.lang}>
        <Diag3D />
      </LangContext.Provider>
    );
  }
  if (MODEL_PREVIEW) {
    const ModelPreview = require('./src/dev/ModelPreview').default;
    return (
      <LangContext.Provider value={prefs.lang}>
        <ModelPreview />
      </LangContext.Provider>
    );
  }
  return (
    <LangContext.Provider value={prefs.lang}>
      <AppNavigator />
      <OfflineBanner />
      <WebUpdate />
      <InstallApp />
      <AppUpdates />
      <StatusBar style="dark" />
    </LangContext.Provider>
  );
}

export default function App() {
  const [loaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  // Portrait everywhere; the VR view switches to landscape itself.
  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
  useEffect(() => {
    if (loaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [loaded, fontError]);

  if (!loaded && !fontError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <Root />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
