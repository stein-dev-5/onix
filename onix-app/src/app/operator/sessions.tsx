import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Avatar } from '../../components/Avatar';
import { EmptyState } from '../../components/Controls';
import { GlassCard } from '../../components/GlassCard';
import { Screen } from '../../components/Screen';
import * as api from '../../services/api';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
import type { CallSession, OperatorUser } from '../../types';
import { formatDate, formatDuration, formatRub } from '../../utils/format';
export default function Sessions() {
  const { user } = useAuth();
  const op = user as OperatorUser;
  const [sessions, setSessions] = useState<CallSession[]>([]);
  useFocusEffect(
    useCallback(() => {
      api
        .listCalls()
        .then((list) => setSessions(list.filter((c) => c.billedSeconds > 0)))
        .catch(() => {});
    }, []),
  );
  const totalMinutes = Math.round(sessions.reduce((n, s) => n + s.billedSeconds, 0) / 60);
  return (
    <Screen tabs title="Сессии" subtitle="История консультаций и заработок">
      <GlassCard tinted strong radius={28} padding={22}>
        <Text style={type.callout}>Заработано за всё время</Text>
        <Text style={styles.total}>{formatRub(op.earned ?? 0)}</Text>
        <Text style={type.caption}>
          {sessions.length} сессий · {totalMinutes} минут
        </Text>
      </GlassCard>

      <GlassCard padding={sessions.length ? 12 : 16}>
        {sessions.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="Здесь будет история"
            text="Все консультации и оплаты за них"
          />
        ) : (
          sessions.map((s, i) => (
            <View key={s.id} style={[styles.row, i > 0 && styles.sep]}>
              <Avatar name={s.clientName} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={type.body}>{s.clientName}</Text>
                <Text style={type.caption}>
                  {formatDate(s.createdAt)} · {s.kind === 'video' ? 'Видео' : 'Аудио'} ·{' '}
                  {formatDuration(s.billedSeconds)}
                </Text>
              </View>
              <Text style={[type.headline, { color: colors.success }]}>
                {formatRub(s.operatorShare, { sign: true })}
              </Text>
            </View>
          ))
        )}
      </GlassCard>
    </Screen>
  );
}
const styles = StyleSheet.create({
  total: { color: colors.text, fontSize: 40, fontWeight: '800', letterSpacing: -1, marginVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.glassBorder },
});
