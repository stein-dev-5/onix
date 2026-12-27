import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { nativeCalls } from '../services/nativeCalls';
import { categoryById } from '../services/categories';
import { useAuth } from '../store/auth';
import { colors, type } from '../theme';
import type { Gender } from '../types';
import { pluralYears } from '../utils/format';
import { Avatar } from './Avatar';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';
import { Screen } from './Screen';
import { useApkUpdate } from './UpdateProvider';
export const GENDER_LABEL: Record<Gender, string> = { male: 'Мужской', female: 'Женский', other: 'Другой' };
function Row({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={17} color="#fff" />
      </View>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      <Text style={[type.callout, { maxWidth: '55%', textAlign: 'right' }]} numberOfLines={2}>
        {value ?? '—'}
      </Text>
    </View>
  );
}
export function ProfileView() {
  const { user, signOut } = useAuth();
  const { state: update, check: checkUpdate, installNow: installUpdate } = useApkUpdate();
  if (!user) return null;
  const isOp = user.role === 'operator';
  const checkingUpdate = update.phase === 'checking';
  const updateBusy = update.phase === 'downloading' || update.phase === 'installing';
  const updateLabel = checkingUpdate
    ? 'Проверяем обновление…'
    : update.phase === 'downloading'
      ? `Скачивание ${Math.round(update.progress * 100)}%`
      : update.phase === 'ready'
        ? 'Готово к установке'
        : update.manifest && update.manifest.versionCode > (update.current?.versionCode ?? 0)
          ? `Доступна версия ${update.manifest.versionName}`
          : update.supported
            ? 'Проверить обновление'
            : 'Доступно в установленном APK';
  return (
    <Screen tabs title="Мой профиль" subtitle="Ваши данные и личные настройки">
      <GlassCard strong radius={28} padding={22}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Avatar name={user.name} uri={user.avatarUri} size={96} online={isOp ? user.online : undefined} />
          <Text style={type.title}>{user.name}</Text>
          <Text style={type.callout}>
            {isOp ? categoryById(user.category).title : 'Клиент'} · {user.email}
          </Text>
          <GlassButton
            title="Редактировать"
            icon="create-outline"
            variant="glass"
            size="md"
            style={{ marginTop: 6, alignSelf: 'stretch' }}
            onPress={() => router.push('/edit-profile')}
          />
        </View>
      </GlassCard>

      <GlassCard padding={8}>
        <Row icon="calendar-outline" label="Возраст" value={user.age ? pluralYears(user.age) : undefined} />
        <Row
          icon="male-female-outline"
          label="Пол"
          value={user.gender ? GENDER_LABEL[user.gender] : undefined}
        />
        {isOp ? (
          <>
            <Row icon="school-outline" label="Образование" value={user.education} />
            <Row
              icon="briefcase-outline"
              label="Опыт"
              value={user.experienceYears ? pluralYears(user.experienceYears) : undefined}
            />
          </>
        ) : null}
      </GlassCard>

      <GlassCard>
        <Text style={[type.caption, { marginBottom: 6 }]}>О СЕБЕ</Text>
        <Text style={[type.body, { lineHeight: 22, color: user.about ? colors.text : colors.textTertiary }]}>
          {user.about || 'Расскажите немного о себе — это поможет подобрать общий язык.'}
        </Text>
      </GlassCard>

      {nativeCalls && (
        <GlassCard>
          <Text style={type.headline}>Звонки на заблокированном экране</Text>
          <Text style={[type.callout, { marginTop: 8, lineHeight: 21 }]}>
            Разрешите полноэкранные уведомления о звонках в настройках Android. Обычные уведомления тоже
            должны быть включены.
          </Text>
          <GlassButton
            title="Настроить входящие звонки"
            icon="notifications-outline"
            variant="glass"
            style={{ marginTop: 16 }}
            onPress={() => nativeCalls.openCallSettings()}
          />
        </GlassCard>
      )}

      <GlassCard padding={8}>
        <Pressable
          disabled={checkingUpdate || updateBusy}
          onPress={() => void (update.phase === 'ready' ? installUpdate() : checkUpdate(true))}
        >
          <View style={[styles.row, { paddingVertical: 10 }]}>
            <View style={styles.rowIcon}>
              <Ionicons name="cloud-download-outline" size={17} color="#fff" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={type.body}>Версия приложения</Text>
              <Text style={type.callout}>
                {update.current ? `${update.current.versionName} (${update.current.versionCode})` : '—'} ·{' '}
                {updateLabel}
              </Text>
            </View>
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            )}
          </View>
        </Pressable>
      </GlassCard>

      <GlassButton
        title="Безопасность и пароль"
        icon="shield-checkmark-outline"
        variant="glass"
        onPress={() => router.push('/security')}
      />
      <GlassButton
        title="Поддержка"
        icon="chatbox-ellipses-outline"
        variant="glass"
        onPress={() => router.push('/support')}
      />

      <Pressable
        onPress={() =>
          Alert.alert('Выйти из аккаунта?', undefined, [
            { text: 'Отмена', style: 'cancel' },
            {
              text: 'Выйти',
              style: 'destructive',
              onPress: async () => {
                await signOut();
                router.replace('/welcome');
              },
            },
          ])
        }
      >
        <GlassCard padding={16}>
          <View style={[styles.row, { paddingVertical: 0 }]}>
            <Ionicons name="log-out-outline" size={20} color={colors.danger} />
            <Text style={[type.body, { color: colors.danger, fontWeight: '600' }]}>Выйти</Text>
          </View>
        </GlassCard>
      </Pressable>
    </Screen>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8 },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
});
