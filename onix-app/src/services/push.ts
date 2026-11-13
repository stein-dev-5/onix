import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { registerDevice } from './api';
import { nativeCalls } from './nativeCalls';

// Remote push is unavailable in Expo Go (SDK 53+) and on web.
const supported =
  Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async notification => {const isCall=notification.request.content.data?.type==='call.incoming';return ({
      // In the foreground the WebSocket already opens the incoming-call screen.
      shouldPlaySound: !isCall,
      shouldSetBadge: false,
      shouldShowBanner: !isCall,
      shouldShowList: !isCall,
    });},
  });
}

/** Asks permission, creates the Android "calls" channel and sends the FCM/APNs token to the server. */
export async function registerForPush(askPermission = true): Promise<void> {
  if (!supported) return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('messages', {name:'Сообщения и поддержка',importance:Notifications.AndroidImportance.HIGH,lockscreenVisibility:Notifications.AndroidNotificationVisibility.PRIVATE});
      await Notifications.setNotificationChannelAsync('calls', {
        name: 'Входящие звонки',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 400, 200, 400],
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }
    let permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted' && askPermission && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
    if (permission.status !== 'granted') return;
    const { data } = await Notifications.getDevicePushTokenAsync();
    await registerDevice(String(data), Platform.OS === 'ios' ? 'ios' : 'android', !!nativeCalls);
  } catch (e) {
    console.warn('push registration failed', e);
  }
}

/** Routes taps on call notifications (including the one that launched the app). */
export function listenForNotificationTaps(onIncomingCall: (callId: string) => void, onOther?: (type:string,id:string)=>void): () => void {
  if (!supported) return () => {};
  const openFromNotification = (data: Record<string, unknown> | undefined) => {
    if (data?.type === 'call.incoming' && typeof data.callId === 'string') onIncomingCall(data.callId);
    if (typeof data?.type==='string' && typeof data?.id==='string') onOther?.(data.type,data.id);
  };
  const last = Notifications.getLastNotificationResponse();
  if (last) openFromNotification(last.notification.request.content.data);
  const sub = Notifications.addNotificationResponseReceivedListener((r) =>
    openFromNotification(r.notification.request.content.data),
  );
  return () => sub.remove();
}

/** Refresh the server token when Firebase rotates it or permissions are changed. */
export function listenForPushTokenChanges(): () => void {
 if (!supported) return () => {};
 const sub = Notifications.addPushTokenListener(({data}) => {
  void registerDevice(String(data), Platform.OS === 'ios' ? 'ios' : 'android', !!nativeCalls).catch(() => {});
 });
 return () => sub.remove();
}
