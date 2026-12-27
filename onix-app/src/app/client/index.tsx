import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar } from '../../components/Avatar';
import { ChipRow, EmptyState } from '../../components/Controls';
import { GlassCard } from '../../components/GlassCard';
import { GlassInput } from '../../components/GlassInput';
import { OperatorCard } from '../../components/OperatorCard';
import { Screen, SectionTitle } from '../../components/Screen';
import * as api from '../../services/api';
import { CATEGORIES } from '../../services/categories';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
import type { CategoryId, ClientUser, OperatorUser } from '../../types';
import { formatRub } from '../../utils/format';
type Filter = 'all' | 'favorites' | CategoryId;
export default function ClientHome() {
  const { user, refresh } = useAuth();
  const client = user as ClientUser;
  const [operators, setOperators] = useState<OperatorUser[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [ops] = await Promise.all([api.listOperators(), refresh()]);
      setOperators(ops);
    } catch (error) {
      setLoadError((error as Error).message || 'Не удалось загрузить специалистов');
    } finally {
      setLoading(false);
    }
  }, [refresh]);
  useFocusEffect(
    useCallback(() => {
      void load().catch(() => {});
    }, [load]),
  );
  const visible = useMemo(
    () =>
      operators
        .filter((o) => filter === 'all' || (filter === 'favorites' ? o.favorite : o.category === filter))
        .filter((o) => !onlineOnly || (o.online && !o.busy))
        .filter((o) => {
          const q = query.trim().toLowerCase();
          return !q || o.name.toLowerCase().includes(q) || (o.about ?? '').toLowerCase().includes(q);
        }),
    [operators, filter, onlineOnly, query],
  );
  const onlineCount = operators.filter((o) => o.online).length;
  const balanceText = formatRub(client.balance);
  const balanceFont = balanceText.length <= 9 ? 34 : balanceText.length <= 12 ? 28 : 22;
  const compactTopup = balanceText.length > 9;
  return (
    <Screen
      tabs
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        try {
          await load();
        } finally {
          setRefreshing(false);
        }
      }}
    >
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={[type.eyebrow, { marginBottom: 8 }]}>ВАШЕ ПРОСТРАНСТВО</Text>
          <Text style={type.title} numberOfLines={1}>
            Как вы сегодня, {client.name.split(' ')[0]}?
          </Text>
        </View>
        <Pressable onPress={() => router.push('/client/profile')}>
          <Avatar name={client.name} uri={client.avatarUri} size={46} />
        </Pressable>
      </View>

      <GlassCard tinted padding={24} radius={22}>
        <Text style={[type.eyebrow, { marginBottom: 14 }]}>ЖИВОЙ РАЗГОВОР</Text>
        <Text style={[type.editorial, { fontSize: 32, lineHeight: 36 }]}>
          Не обязательно справляться в одиночку.
        </Text>
        <Text style={[type.callout, { marginTop: 13, lineHeight: 22 }]}>
          Выберите того, с кем хочется поговорить. Голосом или по видео — как вам комфортнее.
        </Text>
      </GlassCard>

      <Pressable onPress={() => router.push('/client/wallet')}>
        <GlassCard tinted strong radius={20} padding={20}>
          <View style={styles.balanceRow}>
            <View style={styles.balanceText}>
              <Text style={type.callout}>Баланс</Text>
              <Text
                style={[styles.balance, { fontSize: balanceFont }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
              >
                {balanceText}
              </Text>
            </View>
            <Pressable
              style={[styles.topupBtn, compactTopup && styles.topupBtnCompact]}
              onPress={() => router.push('/topup')}
              accessibilityLabel="Пополнить"
            >
              <Ionicons name="add" size={compactTopup ? 24 : 20} color="#fffaf6" />
              {compactTopup ? null : <Text style={styles.topupText}>Пополнить</Text>}
            </Pressable>
          </View>
          <Text style={[type.caption, { marginTop: 10 }]}>Нажмите, чтобы посмотреть историю операций</Text>
        </GlassCard>
      </Pressable>

      <SectionTitle
        action={
          <Pressable onPress={() => setOnlineOnly((v) => !v)} style={styles.onlineToggle}>
            <View
              style={[styles.dot, { backgroundColor: onlineOnly ? colors.success : colors.textTertiary }]}
            />
            <Text style={[type.caption, { color: onlineOnly ? colors.success : colors.textSecondary }]}>
              В сети: {onlineCount}
            </Text>
          </Pressable>
        }
      >
        Специалисты
      </SectionTitle>

      <GlassInput
        icon="search-outline"
        placeholder="Имя, направление или то, что волнует"
        value={query}
        onChangeText={setQuery}
        returnKeyType="search"
      />

      <ChipRow<Filter>
        value={filter}
        onChange={setFilter}
        items={[
          { id: 'all', label: 'Все', icon: 'apps-outline' },
          { id: 'favorites', label: 'Избранные', icon: 'heart-outline' },
          ...CATEGORIES.map((c) => ({
            id: c.id,
            label: c.title,
            icon: c.icon as keyof typeof Ionicons.glyphMap,
          })),
        ]}
      />

      {loadError ? (
        <GlassCard>
          <Text style={[type.callout, { color: colors.danger }]}>{loadError}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()} style={{ paddingTop: 15 }}>
            <Text style={{ color: colors.accent, fontWeight: '600' }}>Попробовать снова</Text>
          </Pressable>
        </GlassCard>
      ) : loading ? (
        <ActivityIndicator color={colors.accent} style={{ padding: 28 }} />
      ) : visible.length === 0 ? (
        <GlassCard>
          <EmptyState
            icon="search-outline"
            title="Никого не нашли"
            text={
              filter === 'favorites'
                ? 'Нажмите ♡ в профиле специалиста, чтобы добавить его сюда'
                : 'Попробуйте другой запрос или категорию'
            }
          />
        </GlassCard>
      ) : (
        visible.map((op) => <OperatorCard key={op.id} op={op} />)
      )}
    </Screen>
  );
}
const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  balanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  balanceText: { flex: 1, minWidth: 0 },
  balance: { color: colors.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.8, marginTop: 2 },
  topupBtnCompact: {
    width: 44,
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  topupBtn: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
  },
  topupText: { color: '#fffaf6', fontWeight: '700', fontSize: 14 },
  onlineToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
