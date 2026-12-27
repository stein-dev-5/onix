import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { GlassBackground } from '../../components/GlassBackground';
import { GlassIconButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import * as api from '../../services/api';
import { stashJoin } from '../../services/callJoin';
import { nativeCalls } from '../../services/nativeCalls';
import { useRealtime } from '../../services/realtime';
import { colors, type } from '../../theme';
import type { CallSession } from '../../types';
import { formatRub } from '../../utils/format';
export default function Incoming() {
  const { id, answer } = useLocalSearchParams<{
    id: string;
    answer?: string;
  }>();
  const answered = useRef(false);
  const insets = useSafeAreaInsets();
  const [call, setCall] = useState<CallSession | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    nativeCalls?.lockScreen(true);
    return () => nativeCalls?.lockScreen(false);
  }, []);
  useEffect(() => {
    api
      .getCall(id)
      .then((c) => (c.status === 'ringing' ? setCall(c) : router.back()))
      .catch(() => router.back());
  }, [id]);
  useEffect(() => {
    const t = setInterval(
      () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
      1500,
    );
    return () => clearInterval(t);
  }, []);
  const gone = (c: CallSession) => {
    if (c.id === id) {
      void nativeCalls?.dismiss(id).catch(() => {});
      router.back();
    }
  };
  useRealtime('call.canceled', gone);
  useRealtime('call.missed', gone);
  const accept = useCallback(async () => {
    if (!call) return;
    setBusy(true);
    try {
      const { join } = await api.acceptCall(call.id);
      await nativeCalls?.dismiss(call.id);
      stashJoin(call.id, join);
      router.replace({
        pathname: '/call/[id]',
        params: { id: call.id, kind: call.kind, peer: call.clientName },
      });
    } catch (e) {
      Alert.alert('Не удалось принять', (e as Error).message);
      router.back();
    }
  }, [call]);
  useEffect(() => {
    if (answer === '1' && call && !answered.current) {
      answered.current = true;
      void accept();
    }
  }, [answer, call, accept]);
  const decline = async () => {
    if (!call) return;
    setBusy(true);
    await api.declineCall(call.id).catch(() => {});
    await nativeCalls?.dismiss(call.id);
    router.back();
  };
  return (
    <View style={[styles.root, { paddingTop: insets.top + 60, paddingBottom: insets.bottom + 48 }]}>
      <StatusBar style="light" />
      <GlassBackground variant="call" />
      <View style={{ alignItems: 'center', gap: 10 }}>
        <Text style={[type.callout, { color: colors.callMuted }]}>
          {call?.kind === 'video' ? 'Входящий видеозвонок' : 'Входящий звонок'}
        </Text>
        <Avatar name={call?.clientName ?? ''} uri={call?.clientAvatarUri} size={130} />
        <Text style={[type.largeTitle, { textAlign: 'center', color: colors.callText }]}>
          {call?.clientName ?? ' '}
        </Text>
        {call ? (
          <GlassCard padding={10} radius={20}>
            <Text style={type.callout}>Ваш тариф {formatRub(call.pricePerMinute)}/мин</Text>
          </GlassCard>
        ) : null}
      </View>

      <View style={{ flex: 1 }} />

      <View style={styles.actions}>
        <View style={styles.action}>
          <GlassIconButton
            accessibilityLabel="Отклонить звонок"
            icon="close"
            tone="danger"
            size={76}
            onPress={busy ? undefined : decline}
          />
          <Text style={[type.callout, { color: colors.callMuted }]}>Отклонить</Text>
        </View>
        <View style={styles.action}>
          <GlassIconButton
            accessibilityLabel="Принять звонок"
            icon={call?.kind === 'video' ? 'videocam' : 'call'}
            size={76}
            tone="light"
            onPress={busy ? undefined : accept}
            style={styles.accept}
          />
          <Text style={[type.callout, { color: colors.callMuted }]}>Принять</Text>
        </View>
      </View>
      <View style={styles.hint}>
        <Ionicons name="shield-checkmark-outline" size={14} color="rgba(255,255,255,0.5)" />
        <Text style={[type.caption, { color: colors.callMuted }]}>Начисления за секунды разговора</Text>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 24 },
  actions: { flexDirection: 'row', justifyContent: 'space-around' },
  action: { alignItems: 'center', gap: 10 },
  accept: { backgroundColor: colors.success, borderColor: 'rgba(255,255,255,0.35)' },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 28 },
});
