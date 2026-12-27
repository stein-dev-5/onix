import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, type } from '../theme';
import { formatDuration, formatPerSecond, formatRubExact } from '../utils/format';
import { GlassCard } from './GlassCard';
type Props =
  | {
      role: 'client';
      pricePerMinute: number;
      spent: number;
      balance: number;
      secondsLeft: number;
    }
  | {
      role: 'operator';
      pricePerMinute: number;
      earned: number;
      feePercent: number;
    };
export function LiveMeter(props: Props) {
  const isClient = props.role === 'client';
  const low = isClient && props.secondsLeft < 60;
  const rate = isClient ? props.pricePerMinute : (props.pricePerMinute * (100 - props.feePercent)) / 100;
  return (
    <GlassCard strong tinted={!low} radius={24} padding={14} style={low ? styles.lowBorder : undefined}>
      <View style={styles.rateRow}>
        <View style={[styles.rateDot, { backgroundColor: isClient ? colors.warning : colors.success }]} />
        <Text style={styles.rate}>
          {isClient ? '−' : '+'}
          {formatPerSecond(rate)}
        </Text>
      </View>

      <View style={styles.cols}>
        <View style={{ flex: 1 }}>
          <Text style={type.caption}>{isClient ? 'Потрачено' : 'Заработано'}</Text>
          <Text style={[styles.big, !isClient && { color: colors.success }]}>
            {formatRubExact(isClient ? props.spent : props.earned)}
          </Text>
        </View>
        {isClient ? (
          <>
            <View style={styles.divider} />
            <View style={{ flex: 1 }}>
              <Text style={type.caption}>Баланс</Text>
              <Text style={[styles.big, low && { color: colors.warning }]}>
                {formatRubExact(props.balance)}
              </Text>
            </View>
          </>
        ) : null}
      </View>

      {isClient ? (
        <View style={styles.footer}>
          <Ionicons
            name={low ? 'alert-circle' : 'hourglass-outline'}
            size={14}
            color={low ? colors.warning : colors.textSecondary}
          />
          <Text style={[type.caption, low && { color: colors.warning }]}>
            {low
              ? `Средства закончатся через ${Math.max(0, props.secondsLeft)} сек — пополните баланс`
              : `Хватит ещё на ${formatDuration(props.secondsLeft)}`}
          </Text>
        </View>
      ) : null}
    </GlassCard>
  );
}
const styles = StyleSheet.create({
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', marginBottom: 10 },
  rateDot: { width: 8, height: 8, borderRadius: 4 },
  rate: { color: colors.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  cols: { flexDirection: 'row', gap: 12 },
  big: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.glassBorder },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  lowBorder: { borderColor: 'rgba(255,200,87,0.7)' },
});
