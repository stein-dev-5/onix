import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, type } from '../theme';
import type { Transaction } from '../types';
import { formatDate, formatRub } from '../utils/format';
const ICON: Record<Transaction['type'], keyof typeof Ionicons.glyphMap> = {
  topup: 'arrow-down',
  call: 'call',
  refund: 'refresh',
  payout: 'arrow-up',
};
export function TransactionRow({ tx }: { tx: Transaction }) {
  const credit = tx.amount > 0;
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.icon,
          { backgroundColor: credit ? 'rgba(52,211,153,0.16)' : 'rgba(255,255,255,0.08)' },
        ]}
      >
        <Ionicons name={ICON[tx.type]} size={18} color={credit ? colors.success : colors.text} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.body} numberOfLines={1}>
          {tx.title}
        </Text>
        <Text style={type.caption}>{formatDate(tx.createdAt)}</Text>
      </View>
      <Text style={[styles.amount, { color: credit ? colors.success : colors.text }]}>
        {formatRub(tx.amount, { sign: true })}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  amount: { fontSize: 16, fontWeight: '700' },
});
