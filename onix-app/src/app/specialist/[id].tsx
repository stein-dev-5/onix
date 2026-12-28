import { ErrorNotice } from '../../components/ErrorNotice';
import { checkCallDevices } from '../../services/useWebRTCCall';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { VoicePlayer } from '../../components/VoiceIntro';
import { Avatar } from '../../components/Avatar';
import { GlassButton, GlassIconButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { GENDER_LABEL } from '../../components/ProfileView';
import { Stars } from '../../components/RateCall';
import { Screen } from '../../components/Screen';
import * as api from '../../services/api';
import { workflows } from '../../services/workflows';
import { stashJoin } from '../../services/callJoin';
import { categoryById } from '../../services/categories';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
import type { CallKind, ClientUser, OperatorUser, Review } from '../../types';
import { affordableSeconds } from '../../utils/billing';
import { formatDate, formatDuration, formatPerSecond, formatRub, pluralYears } from '../../utils/format';
export default function Specialist() {
  const { id } = useLocalSearchParams<{
    id: string;
  }>();
  const { user } = useAuth();
  const client = user as ClientUser;
  const [op, setOp] = useState<OperatorUser | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState<CallKind | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  useFocusEffect(
    useCallback(() => {
      api
        .getOperator(id)
        .then(setOp)
        .catch(() => {
          setOp(null);
          setError('Не удалось загрузить анкету специалиста. Вернитесь в каталог и попробуйте ещё раз.');
        });
      api
        .listReviews(id)
        .then(setReviews)
        .catch(() => {});
    }, [id]),
  );
  const toggleFavorite = async () => {
    if (!op) return;
    const next = !op.favorite;
    setOp({ ...op, favorite: next });
    try {
      await api.setFavorite(op.id, next);
    } catch {
      setOp((o) => (o ? { ...o, favorite: !next } : o));
    }
  };
  if (!op)
    return (
      <Screen back>
        {error ? <ErrorNotice message={error} /> : <Text style={type.callout}>Загружаем анкету…</Text>}
      </Screen>
    );
  const cat = categoryById(op.category);
  const affordable = affordableSeconds(op.pricePerMinute, 0, client.balance);
  const canCall = op.online && !op.busy && op.acceptsCalls !== false;
  const call = async (kind: CallKind) => {
    if (starting) return;
    setStarting(kind);
    setError('');
    try {
      const problem = await checkCallDevices(kind === 'video');
      if (problem) {
        setError(problem);
        return;
      }
      const { call: session, join } = await api.startCall(op.id, kind);
      stashJoin(session.id, join);
      router.push({
        pathname: '/call/[id]',
        params: { id: session.id, kind, peer: op.name },
      });
    } catch (e) {
      const noMoney = (e as api.ApiError).code === 'insufficient_funds';
      if (!noMoney) {
        setError(e instanceof api.ApiError ? e.message : 'Не удалось начать звонок. Попробуйте ещё раз.');
        return;
      }
      Alert.alert('Недостаточно средств', (e as Error).message, [
        { text: 'OK', style: 'cancel' },
        { text: 'Пополнить', onPress: () => router.push('/topup') },
      ]);
    } finally {
      setStarting(null);
    }
  };
  const openChat = async () => {
    try {
      const chat = await workflows.createChat(op.id);
      router.push({ pathname: '/chat/[id]', params: { id: chat.id } });
    } catch (e) {
      Alert.alert('Не удалось открыть чат', (e as Error).message);
    }
  };
  return (
    <Screen
      back
      right={
        <GlassIconButton
          icon={op.favorite ? 'heart' : 'heart-outline'}
          active={op.favorite}
          onPress={toggleFavorite}
        />
      }
    >
      {op.acceptsChat && (
        <GlassCard>
          <Text style={type.headline}>Консультация в переписке</Text>
          <Text style={[type.callout, { marginTop: 10, lineHeight: 22 }]}>
            {formatRub(op.pricePerMessage || 0)} за сообщение до 500 символов. 501–1000 символов — две
            единицы. Ответы специалиста бесплатны.
          </Text>
          <GlassButton
            title="Открыть чат"
            icon="chatbubble-outline"
            variant="glass"
            disabled={!op.online}
            style={{ marginTop: 16 }}
            onPress={() => void openChat()}
          />
        </GlassCard>
      )}
      <GlassCard strong radius={32} padding={24}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Avatar name={op.name} uri={op.avatarUri} size={110} online={op.online} />
          <Text style={[type.title, { marginTop: 6 }]}>{op.name}</Text>
          {(op.acceptsCalls !== false || op.acceptsChat) && (
            <Text style={type.callout}>
              {op.verificationStatus === 'approved'
                ? 'Квалификация подтверждена'
                : 'Квалификация не подтверждена'}
            </Text>
          )}
          <View style={styles.meta}>
            <Ionicons name={cat.icon as keyof typeof Ionicons.glyphMap} size={15} color={colors.accent2} />
            <Text style={[type.callout, { color: colors.accent2, fontWeight: '600' }]}>{cat.title}</Text>
            {op.reviewsCount > 0 ? (
              <>
                <Text style={type.caption}>·</Text>
                <Ionicons name="star" size={14} color={colors.warning} />
                <Text style={type.callout}>
                  {op.rating.toFixed(1)} · {op.reviewsCount} отзывов
                </Text>
              </>
            ) : null}
          </View>
          <View
            style={[
              styles.status,
              {
                backgroundColor: op.busy
                  ? 'rgba(255,200,87,0.16)'
                  : op.online
                    ? 'rgba(52,211,153,0.16)'
                    : 'rgba(255,255,255,0.08)',
              },
            ]}
          >
            <Text
              style={{
                color: op.busy ? colors.warning : op.online ? colors.success : colors.textSecondary,
                fontWeight: '600',
                fontSize: 13,
              }}
            >
              {op.busy ? '● Сейчас на звонке' : op.online ? '● В сети' : 'Сейчас не в сети'}
            </Text>
          </View>
        </View>
      </GlassCard>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {op.acceptsCalls !== false && (
          <Fact
            label="Цена"
            value={`${formatRub(op.pricePerMinute)}/мин`}
            hint={formatPerSecond(op.pricePerMinute)}
          />
        )}
        <Fact label="Опыт" value={op.experienceYears ? pluralYears(op.experienceYears) : '—'} />
        <Fact label="Возраст" value={op.age ? pluralYears(op.age) : '—'} />
      </View>

      {op.voiceUri && <VoicePlayer uri={op.voiceUri} />}
      {op.about ? (
        <GlassCard>
          <Text style={[type.caption, { marginBottom: 6 }]}>О СПЕЦИАЛИСТЕ</Text>
          <Text style={[type.body, { lineHeight: 22 }]}>{op.about}</Text>
        </GlassCard>
      ) : null}

      {op.education || op.gender ? (
        <GlassCard padding={14}>
          {op.education ? <InfoLine icon="school-outline" text={op.education} /> : null}
          {op.gender ? (
            <InfoLine icon="person-outline" text={`Пол: ${GENDER_LABEL[op.gender].toLowerCase()}`} />
          ) : null}
        </GlassCard>
      ) : null}

      {op.acceptsCalls !== false ? (
        <GlassCard tinted padding={18}>
          <Text style={type.callout}>
            На вашем балансе {formatRub(client.balance)} — это{' '}
            <Text style={{ color: colors.text, fontWeight: '700' }}>{formatDuration(affordable)}</Text>{' '}
            разговора. Оплата посекундная: платите только за время, которое говорили.
          </Text>
          {op.busy ? (
            <Text style={[type.caption, { color: colors.warning, marginTop: 8 }]}>
              Специалист сейчас на другом звонке — попробуйте через несколько минут.
            </Text>
          ) : null}
          <ErrorNotice message={error} />
          <View style={{ gap: 10, marginTop: 14 }}>
            <GlassButton
              title="Видеозвонок"
              icon="videocam"
              disabled={!canCall || !!starting}
              loading={starting === 'video'}
              onPress={() => call('video')}
            />
            <GlassButton
              title="Аудиозвонок"
              icon="call"
              variant="glass"
              disabled={!canCall || !!starting}
              loading={starting === 'audio'}
              onPress={() => call('audio')}
            />
          </View>
        </GlassCard>
      ) : !op.acceptsChat ? (
        <GlassCard tinted padding={18}>
          <Text style={type.headline}>Только просмотр</Text>
          <Text style={[type.callout, { marginTop: 6 }]}>
            Эта анкета демонстрационная. Для звонка или переписки выберите специалиста без пометки «Демо».
          </Text>
        </GlassCard>
      ) : null}

      {reviews.length > 0 ? (
        <GlassCard padding={16}>
          <Text style={[type.caption, { marginBottom: 4 }]}>ОТЗЫВЫ</Text>
          {reviews.slice(0, 10).map((r, i) => (
            <View key={r.id} style={[styles.review, i > 0 && styles.sep]}>
              <View style={styles.reviewHead}>
                <Text style={type.headline}>{r.authorName}</Text>
                <Stars value={r.rating} size={13} />
              </View>
              {r.comment ? <Text style={[type.body, { lineHeight: 21 }]}>{r.comment}</Text> : null}
              <Text style={type.caption}>{formatDate(r.createdAt)}</Text>
            </View>
          ))}
        </GlassCard>
      ) : null}
    </Screen>
  );
}
function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <GlassCard style={{ flex: 1 }} padding={12} radius={20}>
      <Text style={type.caption}>{label}</Text>
      <Text style={[type.headline, { fontSize: 15, marginTop: 4 }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint ? <Text style={[type.caption, { marginTop: 2 }]}>{hint}</Text> : null}
    </GlassCard>
  );
}
function InfoLine({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
      <Ionicons name={icon} size={18} color={colors.textSecondary} />
      <Text style={[type.body, { flex: 1 }]}>{text}</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap', justifyContent: 'center' },
  status: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, marginTop: 4 },
  review: { gap: 4, paddingVertical: 10 },
  reviewHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder },
});
