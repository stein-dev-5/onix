import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EmptyState, Segmented } from '../../components/Controls';
import { GlassButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { Screen, SectionTitle } from '../../components/Screen';
import { TransactionRow } from '../../components/TransactionRow';
import * as api from '../../services/api';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
import type { ClientUser, Transaction } from '../../types';
import { formatRub } from '../../utils/format';
type Filter = 'all' | 'in' | 'out';
export default function Wallet() {
  const { user, refresh } = useAuth();
  const client = user as ClientUser;
  const [txs, setTxs] = useState<Transaction[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  useFocusEffect(
    useCallback(() => {
      refresh();
      api
        .listTransactions()
        .then(setTxs)
        .catch(() => {});
    }, [refresh]),
  );
  const stats = useMemo(() => {
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const month = txs.filter((t) => t.createdAt >= monthStart.getTime());
    return {
      toppedUp: month.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0),
      spent: month.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0),
    };
  }, [txs]);
  const visible = txs.filter((t) =>
    filter === 'all' ? true : filter === 'in' ? t.amount > 0 : t.amount < 0,
  );
  return (
    <Screen tabs title="Мой баланс" subtitle="Всё прозрачно, до последней секунды">
      <GlassCard tinted strong radius={28} padding={22}>
        <Text style={type.callout}>Доступно</Text>
        <Text style={styles.balance}>{formatRub(client.balance)}</Text>
        <View style={styles.stats}>
          <View style={{ flex: 1 }}>
            <Text style={type.caption}>Пополнено в этом месяце</Text>
            <Text style={[styles.stat, { color: colors.success }]}>{formatRub(stats.toppedUp)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={{ flex: 1 }}>
            <Text style={type.caption}>Потрачено</Text>
            <Text style={styles.stat}>{formatRub(stats.spent)}</Text>
          </View>
        </View>
        <GlassButton
          title="Пополнить"
          icon="add"
          style={{ marginTop: 18 }}
          onPress={() => router.push('/topup')}
        />
      </GlassCard>

      <SectionTitle>История операций</SectionTitle>
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        items={[
          { id: 'all', label: 'Все' },
          { id: 'in', label: 'Пополнения' },
          { id: 'out', label: 'Списания' },
        ]}
      />

      <GlassCard padding={visible.length ? 12 : 16}>
        {visible.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title="Пока нет операций"
            text="Здесь появятся пополнения и оплата звонков"
          />
        ) : (
          visible.map((tx, i) => (
            <View key={tx.id} style={i > 0 && styles.sep}>
              <TransactionRow tx={tx} />
            </View>
          ))
        )}
      </GlassCard>
    </Screen>
  );
}
const styles = StyleSheet.create({
  balance: { color: colors.text, fontSize: 42, fontWeight: '800', letterSpacing: -1, marginTop: 2 },
  stats: { flexDirection: 'row', marginTop: 18, gap: 16 },
  stat: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 4 },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.glassBorder },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder },
});
