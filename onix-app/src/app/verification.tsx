import * as DocumentPicker from 'expo-document-picker';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { Screen } from '../components/Screen';
import { GlassCard } from '../components/GlassCard';
import { GlassInput } from '../components/GlassInput';
import { GlassButton } from '../components/GlassButton';
import { Segmented } from '../components/Controls';
import { useAuth } from '../store/auth';
import { useRealtime } from '../services/realtime';
import { workflows } from '../services/workflows';
import { useWorkflowLoad } from '../services/useWorkflowLoad';
import { colors, type } from '../theme';
import { verificationLabels } from '../workflowTypes';
export default function Verification() {
  const { user, setUser } = useAuth();
  const { data, error, reload } = useWorkflowLoad(() => workflows.verification(), []);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [calls, setCalls] = useState<boolean | null>(null);
  const [chat, setChat] = useState<boolean | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  useRealtime('profile.reviewed', () => reload());
  if (!user || user.role !== 'operator') return <Redirect href="/" />;
  const op = data?.user || user;
  const missing = [
    !op.age && 'возраст',
    !op.gender && 'пол',
    !op.about?.trim() && 'о себе',
    !op.education?.trim() && 'образование',
  ].filter(Boolean);
  const takesCalls = calls ?? op.acceptsCalls !== false;
  const takesChat = chat ?? !!op.acceptsChat;
  async function action(run: () => Promise<unknown>) {
    setBusy(true);
    setFailure('');
    try {
      await run();
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function pick() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    const file = result.assets[0];
    if (file.size && file.size > 10 * 1024 * 1024) {
      Alert.alert('Слишком большой файл', 'Максимум 10 МБ');
      return;
    }
    await action(async () => {
      const next = await workflows.uploadDocument(
        file.uri,
        file.name,
        file.mimeType || 'application/octet-stream',
      );
      setUser(next.user);
    });
  }
  return (
    <Screen back title="Моя практика" subtitle="Проверка анкеты и форматы консультаций">
      <GlassCard padding={22}>
        <Text style={type.headline}>{verificationLabels[op.verificationStatus || 'draft']}</Text>
        <Text style={[type.callout, { lineHeight: 22, marginTop: 12 }]}>
          Перед появлением в каталоге администратор проверяет анкету и документы о квалификации. После
          изменения анкеты или документов нужна повторная проверка.
        </Text>
        {missing.length > 0 && (
          <Text style={[type.callout, { marginTop: 10 }]}>Заполните в профиле — {missing.join(', ')}.</Text>
        )}
        <GlassButton
          title="Анкета, фото и голос"
          size="md"
          variant="glass"
          style={{ marginTop: 14 }}
          onPress={() => router.push('/edit-profile')}
        />
        {op.verificationNote ? (
          <Text style={[type.body, { marginTop: 14 }]}>{op.verificationNote}</Text>
        ) : null}
      </GlassCard>
      {error || failure ? (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          {failure || error}
        </Text>
      ) : null}
      <GlassCard padding={22}>
        <Text style={type.headline}>Документы</Text>
        <Text style={[type.callout, { marginTop: 8, lineHeight: 21 }]}>
          PDF, JPEG или PNG, до 10 МБ. Видны только вам и администратору. До 10 файлов.
        </Text>
        {!data ? (
          <ActivityIndicator style={{ marginTop: 20 }} color={colors.accent} />
        ) : (
          data.documents.map((d) => (
            <View
              key={d.id}
              style={{ paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.glassBorder }}
            >
              <Text style={type.body}>{d.filename}</Text>
              <Text style={type.caption}>{Math.ceil(d.size / 1024)} КБ</Text>
              <GlassButton
                title="Удалить документ"
                variant="glass"
                size="md"
                disabled={busy}
                style={{ marginTop: 8 }}
                onPress={() =>
                  Alert.alert('Удалить документ?', 'Анкету нужно будет отправить на проверку повторно.', [
                    { text: 'Отмена', style: 'cancel' },
                    {
                      text: 'Удалить',
                      style: 'destructive',
                      onPress: () =>
                        void action(async () => {
                          const next = await workflows.removeDocument(d.id);
                          setUser(next.user);
                        }),
                    },
                  ])
                }
              />
            </View>
          ))
        )}
        <GlassButton
          title="Добавить документ"
          icon="document-attach-outline"
          variant="glass"
          loading={busy}
          style={{ marginTop: 18 }}
          onPress={() => void pick()}
        />
        <GlassButton
          title={op.verificationStatus === 'pending' ? 'Анкета на проверке' : 'Отправить анкету на проверку'}
          disabled={
            busy ||
            op.verificationStatus === 'pending' ||
            op.verificationStatus === 'approved' ||
            missing.length > 0 ||
            !data?.documents.length
          }
          style={{ marginTop: 12 }}
          onPress={() =>
            void action(async () => {
              const next = await workflows.submitVerification();
              setUser(next.user);
            })
          }
        />
      </GlassCard>
      <GlassCard padding={22}>
        <Text style={type.headline}>Как вы консультируете</Text>
        <Text style={[type.caption, { marginTop: 16, marginBottom: 8 }]}>Голосовые и видеозвонки</Text>
        <Segmented
          value={takesCalls ? 'yes' : 'no'}
          onChange={(v) => setCalls(v === 'yes')}
          items={[
            { id: 'yes', label: 'Принимаю' },
            { id: 'no', label: 'Не принимаю' },
          ]}
        />
        <Text style={[type.caption, { marginTop: 16, marginBottom: 8 }]}>Переписка</Text>
        <Segmented
          value={takesChat ? 'yes' : 'no'}
          onChange={(v) => setChat(v === 'yes')}
          items={[
            { id: 'yes', label: 'Принимаю' },
            { id: 'no', label: 'Не принимаю' },
          ]}
        />
        <View style={{ marginTop: 18 }}>
          <GlassInput
            label="Цена сообщения клиента, ₽"
            keyboardType="decimal-pad"
            value={price ?? String((op.pricePerMessage || 0) / 100)}
            onChangeText={setPrice}
          />
        </View>
        <Text style={[type.callout, { marginTop: 10, lineHeight: 21 }]}>
          До 500 символов — одна единица тарифа. 501–1000 — две. Ваши ответы бесплатны для клиента. Новый
          тариф применяется к новым чатам.
        </Text>
        <GlassButton
          title="Сохранить форматы и тариф"
          loading={busy}
          style={{ marginTop: 18 }}
          onPress={() =>
            void action(async () => {
              const value = Math.round(
                Number((price ?? String((op.pricePerMessage || 0) / 100)).replace(',', '.')) * 100,
              );
              if (!Number.isFinite(value)) throw Error('Проверьте стоимость сообщения');
              setUser(await workflows.contactModes(takesCalls, takesChat, value));
            })
          }
        />
      </GlassCard>
    </Screen>
  );
}
