import { ErrorNotice } from '../../components/ErrorNotice';
import { checkCallDevices } from '../../services/useWebRTCCall';
import { StatusBar } from 'expo-status-bar';

import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassIconButton } from '../../components/GlassButton';

import * as api from '../../services/api';
import { stashJoin } from '../../services/callJoin';
import { nativeCalls } from '../../services/nativeCalls';
import { useAuth } from '../../store/auth';
import { useRealtime } from '../../services/realtime';
import { type } from '../../theme';
import type { CallSession } from '../../types';
import { formatRub } from '../../utils/format';
export default function Incoming() {
  const { id, answer } = useLocalSearchParams<{
    id: string;
    answer?: string;
  }>();
  const { ready, user } = useAuth();
  const operatorId = user?.role === 'operator' ? user.id : null;
  const accepting = useRef<string | null>(null);
  const insets = useSafeAreaInsets();
  const [call, setCall] = useState<CallSession | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    nativeCalls?.lockScreen(true);
    return () => nativeCalls?.lockScreen(false);
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (!ready || !operatorId) return;
      let focused = true;
      const close = () => {
        if (!focused) return;
        void nativeCalls?.dismiss(id).catch(() => {});
        router.back();
      };
      api.getCall(id).then((c) => {
        if (!focused) return;
        if (c.status !== 'ringing' || c.operatorId !== operatorId) return close();
        setCall(c);
      }, close);
      return () => {
        focused = false;
      };
    }, [id, ready, operatorId]),
  );
  useFocusEffect(
    useCallback(() => {
      if (nativeCalls || busy || answer === '1' || call?.status !== 'ringing') return;
      const t = setInterval(
        () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
        1500,
      );
      return () => clearInterval(t);
    }, [answer, busy, call]),
  );
  const gone = (c: CallSession) => {
    if (c.id === id) {
      void nativeCalls?.dismiss(id).catch(() => {});
      router.back();
    }
  };
  useRealtime('call.canceled', gone);
  useRealtime('call.missed', gone);
  useRealtime('call.ended', gone);
  const accept = useCallback(async () => {
    if (!call || call.id !== id || accepting.current === id) return;
    accepting.current = id;
    setBusy(true);
    void nativeCalls?.dismiss(call.id).catch(() => {});
    try {
      setError('');
      const problem = await checkCallDevices(call.kind === 'video');
      if (problem) {
        accepting.current = null;
        setBusy(false);
        setError(problem);
        return;
      }
      const { join } = await api.acceptCall(call.id);
      stashJoin(call.id, join);
      router.replace({
        pathname: '/call/[id]',
        params: { id: call.id, kind: call.kind, peer: call.clientName },
      });
    } catch (e) {
      Alert.alert('Не удалось принять', (e as Error).message);
      router.back();
    }
  }, [call, id]);
  // Cold starts can restore the ringing call before the deep link reaches the router.
  // Only an explicit answer from the native call screen authorizes automatic pickup.
  useEffect(() => {
    if (!nativeCalls || call?.id !== id || !operatorId) return;
    let active = true;
    nativeCalls.consumeAnswer(id).then((requested: boolean) => {
      if (active && requested) void accept();
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [answer, call, id, operatorId, accept]);
  const decline = async () => {
    if (!call) return;
    setBusy(true);
    void nativeCalls?.dismiss(call.id).catch(() => {});
    await api.declineCall(call.id).catch(() => {});
    router.back();
  };
  return (
    <LinearGradient
      colors={['#473b35', '#252421', '#18231f']}
      style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 36 }]}
    >
      <StatusBar style="light" />
      <Text style={styles.brand}>Ф Е Н И К С</Text>
      <View style={styles.person}>
        <View style={styles.ring}>
          <Avatar name={call?.clientName || 'Клиент'} uri={call?.clientAvatarUri} size={104} />
        </View>
        <Text numberOfLines={2} adjustsFontSizeToFit style={[type.largeTitle, styles.name]}>
          {call?.clientName || 'Клиент'}
        </Text>
        <Text style={styles.hint}>
          {call?.kind === 'video' ? 'Входящий видеозвонок' : 'Входящий звонок'}
          {call ? ' · ' + formatRub(call.pricePerMinute) + '/мин' : ''}
        </Text>
      </View>
      <ErrorNotice message={error} />
      <View style={styles.actions}>
        <View style={styles.action}>
          <GlassIconButton
            accessibilityLabel="Отклонить звонок"
            icon="call"
            tone="danger"
            size={72}
            style={{ backgroundColor: '#c55247', transform: [{ rotate: '135deg' }] }}
            onPress={busy ? undefined : decline}
          />
          <Text style={styles.caption}>Отклонить</Text>
        </View>
        <View style={styles.action}>
          <GlassIconButton
            accessibilityLabel="Принять звонок"
            icon={call?.kind === 'video' ? 'videocam' : 'call'}
            tone="light"
            size={72}
            style={{ backgroundColor: '#408362' }}
            onPress={busy ? undefined : accept}
          />
          <Text style={styles.caption}>{busy ? 'Подождите…' : 'Ответить'}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 18, alignItems: 'center' },
  brand: { color: '#e4cbb7', fontSize: 13, fontWeight: '600' },
  person: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  ring: {
    padding: 10,
    borderRadius: 74,
    backgroundColor: '#ffffff12',
    borderWidth: 1,
    borderColor: '#ffffff30',
    marginBottom: 8,
  },
  name: { textAlign: 'center', color: '#fffaf3' },
  hint: { color: '#d7d4cb', textAlign: 'center', fontSize: 15 },
  actions: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', maxWidth: 440 },
  action: { alignItems: 'center', gap: 12 },
  caption: { color: '#fffaf3', fontSize: 15 },
});
