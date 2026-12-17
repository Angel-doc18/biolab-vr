// app.json holds the settings; this only changes what differs in the Google
// Play build (EXPO_PUBLIC_STORE=play, see .github/workflows/play-bundle.yml):
// its permanent app ID is com.klass8.app. The APK on klass8.com/download keeps
// com.sciaid.app, so phones that installed it keep getting its updates.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

// The network check (NetInfo) asks for ACCESS_WIFI_STATE, from which Google
// Play infers that a phone MUST have Wi-Fi and hides the app from phones
// without it. Klass8 works on mobile data too, so Wi-Fi is declared optional.
const withOptionalWifi = (config) =>
  withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    const others = (m['uses-feature'] || []).filter((f) => f.$?.['android:name'] !== 'android.hardware.wifi');
    m['uses-feature'] = [...others, { $: { 'android:name': 'android.hardware.wifi', 'android:required': 'false' } }];
    return c;
  });

// The release build is shrunk (R8). Expo creates some module views by name,
// through their (Context, AppContext) constructor; Expo's own rules keep that
// constructor only for views that extend ExpoView. expo-gl's GLView extends
// TextureView, so R8 removed its constructor and every phone closed the moment
// a 3D view opened ("Didn't find a correct constructor", found 2026-12-17 on
// an emulator). Keep that constructor on every view, whatever it extends.
const KEEP_VIEWS = `
# Klass8: views Expo creates by name (expo-gl GLView and the like)
-keepclassmembers class * extends android.view.View {
  public <init>(android.content.Context, expo.modules.kotlin.AppContext);
}
-keep class expo.modules.gl.** { *; }
`;
const withKeptViews = (config) =>
  withDangerousMod(config, [
    'android',
    (c) => {
      const file = path.join(c.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (!now.includes('Klass8: views Expo creates by name')) fs.writeFileSync(file, `${now}\n${KEEP_VIEWS}`);
      return c;
    },
  ]);

module.exports = ({ config }) => {
  const base = withKeptViews(withOptionalWifi(config));
  if (process.env.EXPO_PUBLIC_STORE !== 'play') return base;
  return {
    ...base,
    android: { ...base.android, package: 'com.klass8.app' },
    ios: { ...base.ios, bundleIdentifier: 'com.klass8.app' },
  };
};
