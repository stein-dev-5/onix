import { router, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Alert, AppState, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { AnimatedSplash } from '../components/AnimatedSplash';
import { UpdateProvider } from '../components/UpdateProvider';
import * as api from '../services/api';
import { nativeCalls } from '../services/nativeCalls';
import { listenForNotificationTaps } from '../services/push';
import { useRealtime } from '../services/realtime';
import { AuthProvider, useAuth } from '../store/auth';
import { colors } from '../theme';
import type { CallSession } from '../types';
let shownIncoming: string | null = null;
function openIncoming(callId: string) {
  if (shownIncoming === callId) return;
  shownIncoming = callId;
  router.push({ pathname: '/incoming/[id]', params: { id: callId } });
}
function IncomingCalls() {
  const path = usePathname();
  useEffect(() => {
    const match = path.match(/^\/(?:incoming|call)\/([^/]+)$/);
    if (match) shownIncoming = match[1];
  }, [path]);
  const { user } = useAuth();
  const isOperator = user?.role === 'operator';
  const signedInId = user?.id;
  const { refresh } = useAuth();
  useRealtime('call.incoming', (call: CallSession) => {
    if (!isOperator) return;
    if (nativeCalls)
      void nativeCalls
        .showIncoming(call.id, call.clientName || 'Клиент', call.kind, call.createdAt + 60000)
        .catch(() => {});
    if (AppState.currentState === 'active') openIncoming(call.id);
  });
  useRealtime('profile.reviewed', () => void refresh());
  useRealtime('operator.auto_offline', (d: { message: string }) => {
    refresh();
    Alert.alert('Вы не в сети', d.message);
  });
  useEffect(() => {
    if (!signedInId) return;
    return listenForNotificationTaps(
      (id) => {
        if (isOperator) openIncoming(id);
      },
      (type, id) => {
        if (type === 'chat.message') router.push({ pathname: '/chat/[id]', params: { id } });
        if (type === 'support.reply') router.push({ pathname: '/support', params: { id } });
        if (type === 'profile.reviewed' && isOperator) {
          void refresh();
          router.push('/verification');
        }
      },
    );
  }, [signedInId, isOperator, refresh]);
  useEffect(() => {
    if (!isOperator) return;
    const check = () =>
      api
        .listCalls()
        .then((calls) => {
          const ringing = calls.find((c) => c.status === 'ringing');
          if (ringing) openIncoming(ringing.id);
        })
        .catch(() => {});
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [isOperator]);
  return null;
}
function Splash() {
  const { ready } = useAuth();
  return <AnimatedSplash ready={ready} />;
}
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <AuthProvider>
          <UpdateProvider>
            <StatusBar style="dark" />
            <IncomingCalls />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.bg },
                animation: 'slide_from_right',
                animationDuration: 280,
              }}
            >
              <Stack.Screen name="index" options={{ animation: 'fade' }} />
              <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
              <Stack.Screen name="client" options={{ animation: 'fade' }} />
              <Stack.Screen name="operator" options={{ animation: 'fade' }} />
              <Stack.Screen
                name="topup"
                options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
              />
              <Stack.Screen
                name="incoming/[id]"
                options={{ animation: 'fade', gestureEnabled: false, statusBarStyle: 'light' }}
              />
              <Stack.Screen
                name="call/[id]"
                options={{ animation: 'fade', gestureEnabled: false, statusBarStyle: 'light' }}
              />
              <Stack.Screen
                name="report/[id]"
                options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
              />
            </Stack>
            <Splash />
          </UpdateProvider>
        </AuthProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
});
