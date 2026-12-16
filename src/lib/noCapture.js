// Screenshots and screen recording blocked by the system itself while a GCE
// paper is on screen: on Android the window is marked secure (captures come
// out black). A web page cannot do this; the paper reader has its own web
// guard (PastRead documentHtml) instead.
import { Platform } from 'react-native';
import { usePreventScreenCapture } from 'expo-screen-capture';

export const useNoCapture = Platform.OS === 'web' ? () => {} : usePreventScreenCapture;
