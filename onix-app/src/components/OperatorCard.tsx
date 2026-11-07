import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { categoryById } from '../services/categories';
import { colors, type } from '../theme';
import type { OperatorUser } from '../types';
import { formatRub } from '../utils/format';
import { Avatar } from './Avatar';
import { GlassCard } from './GlassCard';

export function OperatorCard({ op }: { op: OperatorUser }) {
  const cat = categoryById(op.category);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/specialist/[id]', params: { id: op.id } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <GlassCard>
        <View style={styles.row}>
          <Avatar name={op.name} uri={op.avatarUri} size={58} online={op.online} />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[type.headline, { flexShrink: 1 }]} numberOfLines={1}>
                {op.name}
              </Text>
              {op.favorite ? <Ionicons name="heart" size={14} color={colors.orbPink} /> : null}
            </View>
            <View style={styles.meta}>
              <Ionicons name={cat.icon as keyof typeof Ionicons.glyphMap} size={13} color={colors.accent2} />
              <Text style={[type.callout, { color: colors.accent2 }]}>{cat.title}</Text>
              {op.reviewsCount > 0 ? (
                <>
                  <Text style={type.caption}>·</Text>
                  <Ionicons name="star" size={12} color={colors.warning} />
                  <Text style={type.callout}>
                    {op.rating.toFixed(1)} ({op.reviewsCount})
                  </Text>
                </>
              ) : null}
            </View>
            {op.about ? (
              <Text style={[type.callout, { fontSize: 13 }]} numberOfLines={2}>
                {op.about}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.footer}>
          <Text style={[type.caption, { color: op.busy ? colors.warning : op.online ? colors.success : colors.textTertiary }]}>
            {op.busy ? '● На звонке' : op.online ? '● В сети — можно звонить' : 'Не в сети'}
          </Text>
          <View style={styles.price}>
            <Text style={styles.priceText}>{formatRub(op.pricePerMinute)}</Text>
            <Text style={type.caption}>/мин</Text>
          </View>
        </View>
      </GlassCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  footer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  price: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  priceText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
