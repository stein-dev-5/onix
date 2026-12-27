import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { API_URL, getToken } from './http';
export const nativeCalls = Platform.OS === 'android' ? NativeModules.CallRuntime : undefined;
export async function configureNativeCalls(userId: string) {
  const token = getToken();
  if (nativeCalls && token) await nativeCalls.configure(API_URL, token, userId);
}
export function listenNativeCalls(listener: (event: { type: string; callId: string }) => void) {
  if (!nativeCalls) return () => {};
  const sub = new NativeEventEmitter(nativeCalls).addListener('fenixCall', listener);
  return () => sub.remove();
}
