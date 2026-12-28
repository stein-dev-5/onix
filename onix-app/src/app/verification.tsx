import { ErrorNotice } from '../components/ErrorNotice';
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
  const [minute, setMinute] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useRealtime('profile.reviewed', () => reload());
  if (!user || user.role !== 'operator') return <Redirect href="/" />;
  const op = data?.user || user;
  const missing = [
    !op.age && 'возраст',
    !op.gender && 'пол',
    !op.about?.trim() && 'о себе',
    !op.avatarUri && 'фото',
    !op.voiceUri && 'голосовую визитку',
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
        <Text style={[type.headline, { marginTop: 16 }]}>1. Проверка материалов</Text>
        {op.canConsult ? (
          <Text style={[type.callout, { marginTop: 10 }]}>
            Анкета в каталоге. Можно выйти на линию. Комиссия одинакова для обоих статусов.
          </Text>
        ) : (
          <>
            <Text style={[type.callout, { marginTop: 10 }]}>
              Добавьте портрет с одним лицом, чёткую речь от двух секунд и описание вашей практики без
              контактов. ИИ на сервере Феникса проверит материалы. После успешной проверки анкета появится в
              каталоге без подтверждения квалификации.
            </Text>
            {missing.length > 0 && (
              <Text style={[type.callout, { marginTop: 10 }]}>
                Добавьте в профиль — {missing.join(', ')}.
              </Text>
            )}
            {op.materialCheck && (
              <View style={{ gap: 6, marginTop: 12 }}>
                <Text style={type.callout}>
                  {op.materialCheck.photo
                    ? 'Фото принято'
                    : 'Фото — выберите портрет с одним хорошо видимым лицом.'}
                </Text>
                <Text style={type.callout}>
                  {op.materialCheck.voice
                    ? 'Запись принята'
                    : 'Запись — представьтесь вслух без фонового шума.'}
                </Text>
                <Text style={type.callout}>
                  {op.materialCheck.description
                    ? 'Описание принято'
                    : 'Описание — расскажите о работе подробнее, без рекламы и ссылок.'}
                </Text>
              </View>
            )}
            <GlassButton
              style={{ marginTop: 16 }}
              title={busy ? 'Проверяем материалы…' : 'Проверить и опубликовать'}
              disabled={busy || missing.length > 0}
              onPress={() =>
                void action(async () => {
                  const next = await workflows.checkMaterials();
                  setUser(next.user);
                })
              }
            />
          </>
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
      <ErrorNotice message={failure || error || undefined} />
      <GlassCard padding={22}>
        <Text style={type.headline}>2. Подтверждение квалификации</Text>
        <Text style={[type.callout, { marginTop: 8 }]}>
          Необязательно. Заполните образование и отправьте документы администратору. Во время проверки можно
          работать. Для вывода средств нужно подтверждение.
        </Text>
        {!op.canConsult ? (
          <Text style={[type.caption, { marginTop: 10 }]}>Сначала пройдите первый этап.</Text>
        ) : (
          <>
            {!op.education?.trim() && <Text style={type.caption}>Добавьте образование в профиле.</Text>}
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
              title={
                op.verificationStatus === 'pending' ? 'Анкета на проверке' : 'Отправить анкету на проверку'
              }
              disabled={
                busy ||
                op.verificationStatus === 'pending' ||
                op.verificationStatus === 'approved' ||
                !op.education?.trim() ||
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
          </>
        )}
      </GlassCard>
      <GlassCard padding={22}>
        <Text style={type.headline}>Тарифы и форматы</Text>
        <Text style={[type.caption, { marginTop: 16, marginBottom: 8 }]}>Голосовые и видеозвонки</Text>
        <Segmented
          value={takesCalls ? 'yes' : 'no'}
          onChange={(v) => {
            setCalls(v === 'yes');
            setSaved(false);
          }}
          items={[
            { id: 'yes', label: 'Принимаю' },
            { id: 'no', label: 'Не принимаю' },
          ]}
        />
        {takesCalls && (
          <View style={{ marginTop: 16 }}>
            <GlassInput
              label="Цена минуты звонка, ₽"
              keyboardType="decimal-pad"
              value={minute ?? String(op.pricePerMinute / 100)}
              onChangeText={(v) => {
                setMinute(v);
                setSaved(false);
              }}
            />
            <Text style={[type.caption, { marginTop: 8 }]}>От 1 до 10 000 ₽. Оплата по секундам.</Text>
          </View>
        )}
        <Text style={[type.caption, { marginTop: 16, marginBottom: 8 }]}>Переписка</Text>
        <Segmented
          value={takesChat ? 'yes' : 'no'}
          onChange={(v) => {
            setChat(v === 'yes');
            setSaved(false);
          }}
          items={[
            { id: 'yes', label: 'Принимаю' },
            { id: 'no', label: 'Не принимаю' },
          ]}
        />
        {takesChat && (
          <View style={{ marginTop: 18 }}>
            <GlassInput
              label="Цена сообщения клиента, ₽"
              keyboardType="decimal-pad"
              value={price ?? String((op.pricePerMessage || 0) / 100)}
              onChangeText={(v) => {
                setPrice(v);
                setSaved(false);
              }}
            />
            <Text style={[type.callout, { marginTop: 10, lineHeight: 21 }]}>
              До 500 символов — одна единица тарифа. 501–1000 — две. Ваши ответы бесплатны для клиента. Новый
              тариф применяется к новым чатам.
            </Text>
          </View>
        )}
        {saved && <Text style={[type.caption, { marginTop: 12 }]}>Тарифы сохранены</Text>}
        <ErrorNotice message={failure || undefined} />
        <GlassButton
          title="Сохранить тарифы"
          loading={busy}
          style={{ marginTop: 18 }}
          onPress={() =>
            void action(async () => {
              setSaved(false);
              const rate = (text: string, min: number) => {
                const value = Math.round(Number(text.replace(',', '.')) * 100);
                if (!/^\d+([.,]\d{1,2})?$/.test(text) || value < min || value > 1000000)
                  throw Error(
                    min === 100 ? 'Цена минуты от 1 до 10 000 ₽' : 'Цена сообщения от 0,01 до 10 000 ₽',
                  );
                return value;
              };
              const value = takesChat
                ? rate(price ?? String((op.pricePerMessage || 0) / 100), 1)
                : op.pricePerMessage || 0;
              const perMinute = takesCalls ? rate(minute ?? String(op.pricePerMinute / 100), 100) : undefined;
              setUser(await workflows.contactModes(takesCalls, takesChat, value, perMinute));
              setSaved(true);
            })
          }
        />
      </GlassCard>
    </Screen>
  );
}
