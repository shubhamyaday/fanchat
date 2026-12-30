import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { rpc } from './supabase';

export type Alerts = 'on' | 'off' | 'blocked' | 'unsupported';
const native = Platform.OS !== 'web';
if (native) Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) }); // while the app is open it shows its own message
let token = '';

export async function alerts(): Promise<Alerts> {
  if (!native || !Device.isDevice) return 'unsupported';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'on' : p.canAskAgain ? 'off' : 'blocked';
}
export async function register(ask = false): Promise<Alerts> {
  if (!native || !Device.isDevice) return 'unsupported';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('turn', { name: 'Your turn', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 300, 150, 300], sound: 'default' });
    await Notifications.setNotificationChannelAsync('default', { name: 'Other alerts', importance: Notifications.AndroidImportance.DEFAULT });
  }
  if (ask) await Notifications.requestPermissionsAsync();
  const now = await alerts();
  if (now === 'on') {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    try { token = (await Notifications.getExpoPushTokenAsync({ projectId })).data; await rpc('save_push_token', { token }); } catch (e) { console.warn('Alerts are allowed but could not be registered', e); }
  }
  return now;
}
export async function forget() { if (token) await rpc('drop_push_token', { token }).catch(() => {}); token = ''; }
/** Calls back with the page to open when someone taps an alert, including the one that opened the app. */
export function onTap(open: (link: string) => void) {
  if (!native) return () => {};
  const go = (r: Notifications.NotificationResponse | null) => { const l = r?.notification.request.content.data?.link; if (typeof l === 'string') open(l); };
  Notifications.getLastNotificationResponseAsync().then(go);
  const s = Notifications.addNotificationResponseReceivedListener(go); return () => s.remove();
}
