import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '../../components/Avatar';
import { EmptyState, GlassSwitch } from '../../components/Controls';
import { verificationLabels } from '../../workflowTypes';
import { GlassButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { GlassInput } from '../../components/GlassInput';
import { Screen, SectionTitle } from '../../components/Screen';
import * as api from '../../services/api';
import { nativeCalls } from '../../services/nativeCalls';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
import type { CallSession, OperatorUser } from '../../types';
import { formatDate, formatDuration, formatPerSecond, formatRub, rubToKopecks } from '../../utils/format';
const PRESETS = [20, 40, 60, 100];
export default function OperatorHome() {
  const { user, setUser, refresh } = useAuth();
  const op = user as OperatorUser;
  const [sessions, setSessions] = useState<CallSession[]>([]);
  const [toggling, setToggling] = useState(false);
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceInput, setPriceInput] = useState(String(op.pricePerMinute / 100));
  const [savingPrice, setSavingPrice] = useState(false);
  useFocusEffect(
    useCallback(() => {
      refresh();
      api
        .listCalls()
        .then((list) => setSessions(list.filter((c) => c.billedSeconds > 0)))
        .catch(() => {});
    }, [refresh]),
  );
  const today = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const list = sessions.filter((s) => s.createdAt >= start.getTime());
    return {
      count: list.length,
      minutes: Math.round(list.reduce((n, s) => n + s.billedSeconds, 0) / 60),
      earned: list.reduce((n, s) => n + s.operatorShare, 0),
    };
  }, [sessions]);
  const profileIncomplete = !op.about || !op.age || !op.gender;
  const toggleOnline = async (online: boolean) => {
    if (online && op.verificationStatus !== 'approved') {
      Alert.alert(
        op.verificationStatus === 'pending' ? 'Анкета на проверке' : 'Анкета ещё не отправлена',
        op.verificationStatus === 'pending'
          ? 'Администратор проверяет вашу анкету. После подтверждения можно выйти на линию.'
          : 'Откройте «Моя практика», заполните профиль и образование, добавьте документ и отправьте анкету.',
        [
          { text: 'Позже', style: 'cancel' },
          { text: 'Моя практика', onPress: () => router.push('/verification') },
        ],
      );
      return;
    }
    if (online && profileIncomplete) {
      Alert.alert(
        'Заполните профиль',
        'Клиенты выбирают специалистов по анкете. Добавьте возраст, пол и информацию о себе.',
        [
          { text: 'Позже', style: 'cancel' },
          { text: 'Заполнить', onPress: () => router.push('/edit-profile') },
        ],
      );
      return;
    }
    if (online && nativeCalls) {
      const permission = await nativeCalls.permissions();
      if (!permission.notifications || (op.acceptsCalls !== false && !permission.fullScreen)) {
        Alert.alert(
          'Разрешите входящие звонки',
          'Включите уведомления и полноэкранные звонки, чтобы видеть вызов при заблокированном телефоне.',
          [
            { text: 'Позже', style: 'cancel' },
            { text: 'Настройки', onPress: () => nativeCalls.openCallSettings() },
          ],
        );
        return;
      }
    }
    setToggling(true);
    try {
      setUser(await api.setOnline(online));
    } catch (e) {
      Alert.alert('Ошибка', (e as Error).message);
    } finally {
      setToggling(false);
    }
  };
  const savePrice = async (rubles: number) => {
    setSavingPrice(true);
    try {
      const next = await api.setPrice(rubToKopecks(rubles));
      setUser(next);
      setPriceInput(String(next.pricePerMinute / 100));
      setEditingPrice(false);
    } catch (e) {
      Alert.alert('Ошибка', (e as Error).message);
    } finally {
      setSavingPrice(false);
    }
  };
  return (
    <Screen tabs background={op.online ? 'default' : 'warm'}>
      <GlassCard>
        <Text style={type.headline}>{verificationLabels[op.verificationStatus || 'draft']}</Text>
        {op.verificationNote && <Text style={[type.callout, { marginTop: 8 }]}>{op.verificationNote}</Text>}
        <GlassButton
          title="Моя практика: проверка и тариф чата"
          icon="shield-checkmark-outline"
          variant="glass"
          style={{ marginTop: 14 }}
          onPress={() => router.push('/verification')}
        />
      </GlassCard>
      <View style={styles.top}>
        <Avatar name={op.name} uri={op.avatarUri} size={50} online={op.online} />
        <View style={{ flex: 1 }}>
          <Text style={[type.eyebrow, { marginBottom: 8 }]}>ВАША ПРАКТИКА</Text>
          <Text style={type.title} numberOfLines={1}>
            {op.name}
          </Text>
        </View>
      </View>

      <GlassCard tinted={op.online} strong radius={22} padding={20}>
        <View style={styles.statusRow}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={[styles.pulse, { backgroundColor: op.online ? colors.success : colors.textTertiary }]}
              />
              <Text style={styles.statusTitle}>{op.online ? 'Вы в сети' : 'Вы не в сети'}</Text>
            </View>
            <Text style={type.callout}>
              {op.online ? 'Клиенты видят вас и могут позвонить' : 'Включите, чтобы принимать клиентов'}
            </Text>
          </View>
          <GlassSwitch value={op.online} onChange={toggleOnline} disabled={toggling} />
        </View>
      </GlassCard>

      {profileIncomplete ? (
        <Pressable onPress={() => router.push('/edit-profile')}>
          <GlassCard padding={14} style={{ borderColor: 'rgba(255,200,87,0.5)' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Ionicons name="alert-circle" size={22} color={colors.warning} />
              <Text style={[type.body, { flex: 1 }]}>Заполните анкету, чтобы выйти в сеть</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </View>
          </GlassCard>
        </Pressable>
      ) : null}

      <GlassCard radius={24} padding={20}>
        <View style={styles.priceHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={type.callout}>Ваша цена</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
              <Text
                style={[styles.price, { flexShrink: 1 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
              >
                {formatRub(op.pricePerMinute)}
              </Text>
              <Text style={type.callout}>/ мин</Text>
            </View>
          </View>
          {!editingPrice ? (
            <GlassButton title="Изменить" variant="glass" size="md" onPress={() => setEditingPrice(true)} />
          ) : null}
        </View>

        {editingPrice ? (
          <View style={{ gap: 12, marginTop: 16 }}>
            <GlassInput
              value={priceInput}
              onChangeText={(t) => setPriceInput(t.replace(/[^0-9.,]/g, ''))}
              keyboardType="decimal-pad"
              suffix="₽ / мин"
              autoFocus
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {PRESETS.map((p) => (
                <Pressable key={p} style={styles.preset} onPress={() => setPriceInput(String(p))}>
                  <Text style={styles.presetText}>{p} ₽</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GlassButton
                title="Отмена"
                variant="glass"
                size="md"
                style={{ flex: 1 }}
                onPress={() => {
                  setPriceInput(String(op.pricePerMinute / 100));
                  setEditingPrice(false);
                }}
              />
              <GlassButton
                title="Сохранить"
                size="md"
                style={{ flex: 1 }}
                loading={savingPrice}
                onPress={() => savePrice(Number(priceInput.replace(',', '.')))}
              />
            </View>
          </View>
        ) : (
          <Text style={[type.caption, { marginTop: 8 }]}>
            Это {formatPerSecond(op.pricePerMinute)} — клиент платит за каждую секунду разговора
          </Text>
        )}
      </GlassCard>

      <View style={styles.stats}>
        <Stat label="Сегодня" value={formatRub(today.earned)} icon="cash-outline" />
        <Stat label="Минут" value={String(today.minutes)} icon="time-outline" />
        <Stat label="Всего" value={formatRub(op.earned ?? 0)} icon="trending-up-outline" />
      </View>

      <SectionTitle>Последние сессии</SectionTitle>
      <GlassCard padding={sessions.length ? 12 : 16}>
        {sessions.length === 0 ? (
          <EmptyState
            icon="chatbubbles-outline"
            title="Сессий пока нет"
            text="Когда клиент позвонит, входящий звонок появится на экране"
          />
        ) : (
          sessions.slice(0, 5).map((s, i) => (
            <View key={s.id} style={[styles.session, i > 0 && styles.sep]}>
              <Avatar name={s.clientName} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={type.body}>{s.clientName}</Text>
                <Text style={type.caption}>
                  {formatDate(s.createdAt)} · {formatDuration(s.billedSeconds)} ·{' '}
                  {s.kind === 'video' ? 'видео' : 'аудио'}
                </Text>
              </View>
              <Text style={[type.headline, { color: colors.success }]}>
                {formatRub(s.operatorShare, { sign: true })}
              </Text>
            </View>
          ))
        )}
      </GlassCard>
      <GlassButton
        title="Все звонки"
        icon="time-outline"
        variant="glass"
        onPress={() => router.push('/operator/sessions')}
      />
    </Screen>
  );
}
function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <GlassCard style={{ flex: 1 }} padding={14} radius={20}>
      <Ionicons name={icon} size={18} color={colors.accent2} />
      <Text style={[type.headline, { marginTop: 8 }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={type.caption}>{label}</Text>
    </GlassCard>
  );
}
const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  pulse: { width: 10, height: 10, borderRadius: 5 },
  priceHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  price: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.8 },
  preset: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.48)',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
  },
  presetText: { color: colors.text, fontWeight: '600' },
  stats: { flexDirection: 'row', gap: 10 },
  session: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder },
});
