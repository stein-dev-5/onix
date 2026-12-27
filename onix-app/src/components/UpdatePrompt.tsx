import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { colors, radius, type } from '../theme';
import type { ApkUpdateState } from './UpdateProvider';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';
interface Props {
  state: ApkUpdateState;
  onStart: () => Promise<void>;
  onInstall: () => Promise<void>;
  onDismiss: () => void;
}
export function UpdatePrompt({ state, onStart, onInstall, onDismiss }: Props) {
  const { phase, manifest, progress, downloaded, total, error } = state;
  const visible =
    phase === 'available' ||
    phase === 'downloading' ||
    phase === 'ready' ||
    phase === 'installing' ||
    phase === 'error';
  if (!visible) return null;
  const percent = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const busy = phase === 'downloading' || phase === 'installing';
  const version = manifest?.versionName ? `Версия ${manifest.versionName}` : 'Новая версия';
  return (
    <Modal
      transparent
      animationType="fade"
      visible
      statusBarTranslucent
      onRequestClose={() => {
        if (!busy) onDismiss();
      }}
    >
      <View style={styles.backdrop}>
        <GlassCard strong radius={28} padding={22} style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons
              name={phase === 'error' ? 'alert-circle-outline' : 'cloud-download-outline'}
              size={28}
              color={phase === 'error' ? colors.danger : colors.accent}
            />
          </View>

          <Text style={styles.title}>{titleFor(phase)}</Text>
          <Text style={styles.subtitle}>
            {version} · {formatBytes(manifest?.size)}
          </Text>

          {phase === 'available' ? (
            <>
              <Text style={styles.body}>
                {manifest?.notes ||
                  'Установите новую версию поверх текущей — аккаунт, баланс и история сохранятся.'}
              </Text>
              <Text style={styles.hint}>
                Приложение скачает APK и откроет системный установщик. После этого нужно нажать «Обновить».
              </Text>
            </>
          ) : null}

          {phase === 'downloading' ? (
            <View style={styles.progressBlock}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.max(2, percent)}%` }]} />
              </View>
              <View style={styles.progressRow}>
                <Text style={styles.progressText}>
                  {percent}% · {formatBytes(downloaded)}
                  {total > 0 ? ` из ${formatBytes(total)}` : ''}
                </Text>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
              <Text style={styles.hint}>Можно свернуть приложение — загрузка продолжится.</Text>
            </View>
          ) : null}

          {phase === 'ready' ? (
            <Text style={styles.body}>
              Файл скачан и проверен. Сейчас откроется установщик Android — нажмите «Обновить».
            </Text>
          ) : null}

          {phase === 'installing' ? <Text style={styles.body}>Открываем системный установщик…</Text> : null}

          {phase === 'error' ? (
            <Text style={[styles.body, { color: colors.danger }]}>
              {error || 'Не удалось обновить приложение.'}
            </Text>
          ) : null}

          <View style={styles.actions}>
            {phase === 'available' ? (
              <GlassButton
                title="Скачать и установить"
                icon="download-outline"
                onPress={() => void onStart()}
              />
            ) : null}
            {phase === 'downloading' ? <GlassButton title="Скачиваем…" loading disabled /> : null}
            {phase === 'ready' ? (
              <GlassButton
                title="Установить"
                icon="phone-portrait-outline"
                onPress={() => void onInstall()}
              />
            ) : null}
            {phase === 'installing' ? <GlassButton title="Открываем установщик…" loading disabled /> : null}
            {phase === 'error' ? (
              <GlassButton title="Попробовать снова" icon="refresh" onPress={() => void onStart()} />
            ) : null}
            <GlassButton title="Позже" variant="glass" disabled={busy} onPress={onDismiss} />
          </View>
        </GlassCard>
      </View>
    </Modal>
  );
}
function titleFor(phase: ApkUpdateState['phase']): string {
  switch (phase) {
    case 'available':
      return 'Доступно обновление';
    case 'downloading':
      return 'Скачиваем обновление';
    case 'ready':
      return 'Обновление готово';
    case 'installing':
      return 'Почти готово';
    default:
      return 'Не получилось обновить';
  }
}
function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'размер уточняется';
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.round(bytes / 1024)} КБ`;
  return `${mb.toFixed(1).replace('.', ',')} МБ`;
}
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(35,42,34,0.5)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderColor: colors.glassBorder,
    borderRadius: radius.xl,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sageSoft,
    marginBottom: 14,
  },
  title: { ...type.title, fontSize: 24 },
  subtitle: { ...type.callout, marginTop: 4 },
  body: { ...type.body, marginTop: 16, lineHeight: 22 },
  hint: { ...type.caption, marginTop: 10, lineHeight: 17 },
  progressBlock: { marginTop: 18 },
  progressTrack: {
    height: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 10,
  },
  progressText: { ...type.callout, flex: 1 },
  actions: { gap: 10, marginTop: 22 },
});
