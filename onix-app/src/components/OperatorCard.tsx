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
  const previewOnly = op.acceptsCalls === false && !op.acceptsChat;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`О специалисте: ${op.name}`}
      onPress={() => router.push({ pathname: '/specialist/[id]', params: { id: op.id } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.82 : 1 })}
    >
      <GlassCard padding={20}>
        <View style={styles.header}>
          <Avatar name={op.name} uri={op.avatarUri} size={64} />
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={[type.headline, { fontSize: 18 }]} numberOfLines={1}>
              {op.name}
            </Text>
            <Text style={type.callout}>
              {cat.title}
              {op.experienceYears ? ` · ${op.experienceYears} лет практики` : ''}
            </Text>
            {!previewOnly && (
              <Text style={type.caption}>
                {op.verificationStatus === 'approved'
                  ? 'Квалификация подтверждена'
                  : 'Квалификация не подтверждена'}
              </Text>
            )}
            <View style={styles.meta}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: op.busy
                      ? colors.warning
                      : op.online
                        ? colors.success
                        : colors.textTertiary,
                  },
                ]}
              />
              <Text
                style={[
                  type.caption,
                  { color: op.online && !op.busy ? colors.success : colors.textTertiary },
                ]}
              >
                {op.busy ? 'На звонке' : op.online ? 'В сети' : 'Не в сети'}
              </Text>
            </View>
          </View>
          {op.favorite && <Ionicons name="heart" color={colors.accent2} size={17} />}
        </View>
        {!!op.about && (
          <Text style={[type.callout, { fontSize: 14, lineHeight: 22, marginTop: 16 }]} numberOfLines={2}>
            {op.about}
          </Text>
        )}
        <View style={styles.footer}>
          <View style={{ gap: 3 }}>
            {previewOnly ? (
              <Text style={type.callout}>Только просмотр</Text>
            ) : (
              <>
                {' '}
                <Text style={[type.title, { fontSize: 23 }]}>
                  {formatRub(op.acceptsCalls === false ? op.pricePerMessage || 0 : op.pricePerMinute)}
                  <Text style={type.caption}> {op.acceptsCalls === false ? ' / сообщение' : ' / мин'}</Text>
                </Text>
                {op.reviewsCount > 0 ? (
                  <View style={styles.meta}>
                    <Ionicons name="star" color={colors.warning} size={12} />
                    <Text style={type.caption}>
                      {op.rating.toFixed(1)} · {op.reviewsCount} отзывов
                    </Text>
                  </View>
                ) : (
                  <Text style={type.caption}>Познакомьтесь со специалистом</Text>
                )}
              </>
            )}
          </View>
          <View style={styles.action}>
            <Text style={{ fontSize: 12, color: colors.accent, fontWeight: '600' }}>Подробнее</Text>
            <Ionicons name="arrow-forward" size={16} color={colors.accent} />
          </View>
        </View>
      </GlassCard>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  header: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  meta: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.glassBorder,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    padding: 11,
    borderRadius: 10,
    backgroundColor: colors.sageSoft,
  },
});
