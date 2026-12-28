import { ErrorNotice } from '../../components/ErrorNotice';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../../components/Avatar';
import { GlassBackground } from '../../components/GlassBackground';
import { GlassButton, GlassIconButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { LiveMeter } from '../../components/LiveMeter';
import { RateCall } from '../../components/RateCall';
import * as api from '../../services/api';
import { takeJoin } from '../../services/callJoin';
import { listenNativeCalls, nativeCalls } from '../../services/nativeCalls';
import { useRealtime } from '../../services/realtime';
import { useWebRTCCall } from '../../services/useWebRTCCall';
import { useCallDiagnostics } from '../../services/useCallDiagnostics';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
import type { CallKind, CallSession, Join } from '../../types';
import { affordableSeconds, costFor, operatorShare } from '../../utils/billing';
import { formatDuration, formatPerSecond, formatRub } from '../../utils/format';
interface Anchor {
  seconds: number;
  at: number;
  total: number;
  balance: number;
  fee: number;
}
const FINAL = new Set(['ended', 'declined', 'missed', 'canceled']);
const FINAL_TEXT: Record<string, string> = {
  declined: 'Специалист отклонил звонок',
  missed: 'Специалист не ответил',
  canceled: 'Звонок отменён',
  insufficient_funds: 'На балансе закончились средства',
  hangup_operator: 'Специалист завершил звонок',
  hangup_client: 'Звонок завершён',
  server_restart: 'Звонок прервался',
  admin: 'Звонок завершён службой поддержки',
};
export default function CallScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    id: string;
    kind: CallKind;
    peer: string;
  }>();
  const { user } = useAuth();
  const isVideo = params.kind === 'video';
  const isClient = user?.role === 'client';
  const [join, setJoin] = useState<Join | null>(() => takeJoin(params.id));
  const [joinError, setJoinError] = useState('');
  const [call, setCall] = useState<CallSession | null>(null);
  const startBalance = user?.role === 'client' ? user.balance : 0;
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const status = call?.status ?? 'ringing';
  const media = useWebRTCCall(join, isVideo, !!isClient, status === 'active', params.peer);
  const isFinal = FINAL.has(status);
  useCallDiagnostics(params.id, media, !isFinal);
  useEffect(() => {
    nativeCalls?.lockScreen(!isFinal);
    return () => nativeCalls?.lockScreen(false);
  }, [isFinal]);
  useEffect(() => {
    api
      .getCall(params.id)
      .then((c) => {
        setCall(c);
        if (c.status === 'active') {
          setAnchor({
            seconds: c.billedSeconds,
            at: Date.now(),
            total: c.total,
            balance: startBalance,
            fee: c.feePercent ?? 0,
          });
        }
      })
      .catch(() => {});
    if (!join)
      api
        .joinCall(params.id)
        .then(setJoin)
        .catch(() => setJoinError('Не удалось подключиться к звонку. Проверьте сеть и перезвоните.'));
  }, [params.id]);
  const onCallEvent = (c: CallSession) => {
    if (c.id === params.id) setCall(c);
  };
  useRealtime('call.accepted', (c: CallSession) => {
    if (c.id !== params.id) return;
    setCall(c);
    setAnchor({ seconds: 0, at: Date.now(), total: 0, balance: startBalance, fee: c.feePercent ?? 0 });
  });
  useRealtime('call.declined', onCallEvent);
  useRealtime('call.canceled', onCallEvent);
  useRealtime('call.missed', onCallEvent);
  useRealtime('call.ended', onCallEvent);
  useRealtime('call.billed', (d: { call: CallSession; balance?: number; feePercent?: number }) => {
    if (d.call.id !== params.id) return;
    setCall(d.call);
    setAnchor((a) => ({
      seconds: d.call.billedSeconds,
      at: Date.now(),
      total: d.call.total,
      balance: d.balance ?? a?.balance ?? startBalance,
      fee: d.feePercent ?? a?.fee ?? 0,
    }));
  });
  useEffect(() => {
    if (status !== 'active') return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [status]);
  const { leave } = media;
  useEffect(() => {
    if (isFinal) leave();
  }, [isFinal, leave]);
  const hangup = useCallback(async () => {
    try {
      setCall(await api.endCall(params.id));
    } catch (e) {
      Alert.alert('Ошибка', (e as Error).message);
    }
  }, [params.id]);
  const failedCall = useRef<string | null>(null);
  useEffect(() => {
    if (isFinal || (!joinError && media.status !== 'error') || failedCall.current === params.id) return;
    failedCall.current = params.id;
    void hangup();
  }, [hangup, isFinal, joinError, media.status, params.id]);
  const leaveMedia = media.leave;
  useEffect(
    () =>
      listenNativeCalls((event) => {
        if (event.callId !== params.id) return;
        if (event.type === 'ended') {
          leaveMedia();
          void api
            .getCall(params.id)
            .then(setCall)
            .catch(() => {});
        }
        if (event.type === 'error') {
          void hangup();
          Alert.alert(
            'Звонок прерван',
            'Android не разрешил продолжать разговор в фоне. Проверьте разрешение микрофона.',
          );
        }
      }),
    [params.id, hangup, leaveMedia],
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active')
        void api
          .getCall(params.id)
          .then(setCall)
          .catch(() => {});
    });
    return () => sub.remove();
  }, [params.id]);
  const confirmHangup = useCallback(() => {
    if (status === 'ringing') return void hangup();
    Alert.alert('Завершить звонок?', undefined, [
      { text: 'Нет', style: 'cancel' },
      { text: 'Завершить', style: 'destructive', onPress: hangup },
    ]);
  }, [status, hangup]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isFinal) router.back();
      else if (nativeCalls && status === 'active') nativeCalls.moveToBackground();
      else confirmHangup();
      return true;
    });
    return () => sub.remove();
  }, [isFinal, status, confirmHangup]);
  const price = call?.pricePerMinute ?? 0;
  const liveSeconds = anchor ? anchor.seconds + Math.max(0, Math.floor((now - anchor.at) / 1000)) : 0;
  const liveTotal = anchor ? Math.max(anchor.total, costFor(price, liveSeconds)) : 0;
  const liveBalance = anchor ? Math.max(0, anchor.balance - (liveTotal - anchor.total)) : startBalance;
  const secondsLeft = affordableSeconds(price, liveSeconds, liveBalance) - liveSeconds;
  const seconds = isFinal && call ? call.billedSeconds : liveSeconds;
  if (call && isFinal) {
    const reason = FINAL_TEXT[call.endReason ?? call.status] ?? 'Звонок завершён';
    const wasTalk = call.billedSeconds > 0;
    return (
      <View style={styles.summaryRoot}>
        <Stack.Screen options={{ statusBarStyle: 'dark' }} />
        <StatusBar style="dark" />
        <GlassBackground />

        <KeyboardAwareScrollView
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.summaryContent,
            { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 },
          ]}
        >
          <View style={{ alignItems: 'center', gap: 12 }}>
            <View style={[styles.doneIcon, !wasTalk && styles.doneIconMuted]}>
              <Ionicons name={wasTalk ? 'checkmark' : 'call-outline'} size={40} color="#fff" />
            </View>
            <Text style={[type.title, { textAlign: 'center' }]}>{reason}</Text>
            <Text style={type.callout}>{params.peer}</Text>
          </View>
          <ErrorNotice message={joinError || (media.status === 'error' ? media.error : undefined)} />
          {wasTalk ? (
            <GlassCard strong radius={28} padding={20} style={{ marginTop: 32 }}>
              <SummaryRow label="Длительность" value={formatDuration(seconds)} />
              <SummaryRow
                label="Тариф"
                value={`${formatRub(call.pricePerMinute)}/мин · ${formatPerSecond(call.pricePerMinute)}`}
              />
              <View style={styles.summaryTotal}>
                <Text style={type.headline}>{isClient ? 'Итого' : 'Ваш доход'}</Text>
                <Text style={[type.title, { fontSize: 24 }]}>
                  {formatRub(isClient ? call.total : call.operatorShare)}
                </Text>
              </View>
            </GlassCard>
          ) : null}
          {wasTalk && isClient && !call.reviewed ? (
            <View style={{ marginTop: 16 }}>
              <RateCall callId={call.id} peer={params.peer ?? ''} />
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          {call.status === 'ended' ? (
            <Pressable
              style={styles.reportLink}
              onPress={() =>
                router.push({ pathname: '/report/[id]', params: { id: call.id, peer: params.peer } })
              }
            >
              <Ionicons name="flag-outline" size={15} color={colors.textSecondary} />
              <Text style={type.callout}>Сообщить о проблеме</Text>
            </Pressable>
          ) : null}
          <GlassButton title="Готово" onPress={() => router.back()} />
        </KeyboardAwareScrollView>
      </View>
    );
  }
  const RemoteView = media.RemoteView;
  const LocalView = media.LocalView;
  const showRemoteVideo = isVideo && status === 'active' && RemoteView != null;
  const statusText =
    media.status === 'error'
      ? 'Не удалось подключиться'
      : status === 'ringing'
        ? isClient
          ? 'Вызов…'
          : 'Подключение…'
        : media.status === 'joined'
          ? 'Вы на связи'
          : 'Соединяем с собеседником…';
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ statusBarStyle: 'light' }} />
      <StatusBar style="light" />
      <GlassBackground variant="call" />

      {showRemoteVideo && RemoteView ? <RemoteView style={StyleSheet.absoluteFill} /> : null}

      <View style={[styles.overlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 28 }]}>
        {nativeCalls && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Свернуть звонок"
            onPress={() => nativeCalls.moveToBackground()}
            style={{ position: 'absolute', left: 18, top: insets.top + 14, padding: 12, zIndex: 5 }}
          >
            <Ionicons name="chevron-down" size={24} color={colors.callText} />
          </Pressable>
        )}
        <View style={{ alignItems: 'center', gap: 6 }}>
          {!showRemoteVideo ? <Avatar name={params.peer ?? ''} size={120} /> : null}
          <Text style={[type.title, { marginTop: 14, color: colors.callText }]}>{params.peer}</Text>
          <Text style={styles.status}>{statusText}</Text>
          {status === 'active' && <Text style={styles.timer}>{formatDuration(seconds)}</Text>}
          <ErrorNotice
            message={
              media.available ? media.error : 'Звонки недоступны. Обновите приложение и попробуйте снова.'
            }
          />
        </View>

        {isVideo && LocalView && !media.cameraOff ? (
          <View style={[styles.preview, { top: insets.top + 16 }]}>
            <LocalView style={{ flex: 1 }} />
          </View>
        ) : null}

        <View style={{ flex: 1 }} />

        {call && status === 'active' ? (
          <View style={{ marginBottom: 14 }}>
            {isClient ? (
              <LiveMeter
                role="client"
                pricePerMinute={price}
                spent={liveTotal}
                balance={liveBalance}
                secondsLeft={secondsLeft}
              />
            ) : (
              <LiveMeter
                role="operator"
                pricePerMinute={price}
                earned={operatorShare(liveTotal, anchor?.fee ?? 0)}
                feePercent={anchor?.fee ?? 0}
              />
            )}
          </View>
        ) : null}

        <View style={styles.controlPanel}>
          <View style={styles.controls}>
            <GlassIconButton
              tone="call"
              accessibilityLabel={media.muted ? 'Включить микрофон' : 'Выключить микрофон'}
              icon={media.muted ? 'mic-off' : 'mic'}
              active={media.muted}
              size={56}
              onPress={media.toggleMute}
            />
            {isVideo ? (
              <>
                <GlassIconButton
                  tone="call"
                  accessibilityLabel={media.cameraOff ? 'Включить камеру' : 'Выключить камеру'}
                  icon={media.cameraOff ? 'videocam-off' : 'videocam'}
                  active={media.cameraOff}
                  size={56}
                  onPress={media.toggleCamera}
                />
                <GlassIconButton
                  tone="call"
                  accessibilityLabel="Переключить камеру"
                  icon="camera-reverse"
                  size={56}
                  onPress={media.switchCamera}
                />
              </>
            ) : (
              <GlassIconButton
                tone="call"
                accessibilityLabel={media.speakerOn ? 'Выключить динамик' : 'Включить динамик'}
                icon={media.speakerOn ? 'volume-high' : 'volume-medium'}
                active={media.speakerOn}
                size={56}
                onPress={media.toggleSpeaker}
              />
            )}
            <GlassIconButton
              accessibilityLabel="Завершить звонок"
              icon="call"
              tone="danger"
              size={64}
              onPress={confirmHangup}
              style={styles.hangup}
            />
          </View>
        </View>
      </View>
    </View>
  );
}
function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={type.callout}>{label}</Text>
      <Text style={type.body}>{value}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.callBg },
  summaryRoot: { flex: 1, backgroundColor: colors.bg },
  summaryContent: { flexGrow: 1, paddingHorizontal: 20 },
  overlay: { flex: 1, paddingHorizontal: 22 },
  status: { color: colors.callMuted, fontSize: 12, fontVariant: ['tabular-nums'] },
  preview: {
    position: 'absolute',
    right: 0,
    width: 110,
    height: 160,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: '#000',
  },
  timer: {
    fontSize: 46,
    fontWeight: '300',
    color: colors.callText,
    letterSpacing: -1,
    marginTop: 14,
    fontVariant: ['tabular-nums'],
  },
  controlPanel: {
    backgroundColor: '#ffffff0a',
    borderWidth: 1,
    borderColor: '#ffffff12',
    borderRadius: 24,
    padding: 15,
  },
  controls: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  hangup: { transform: [{ rotate: '135deg' }] },
  doneIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(52,211,153,0.3)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.6)',
  },
  doneIconMuted: { backgroundColor: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.25)' },
  reportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  summaryTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
});
