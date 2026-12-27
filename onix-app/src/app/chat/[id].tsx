import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../store/auth';
import { workflows } from '../../services/workflows';
import { useWorkflowLoad } from '../../services/useWorkflowLoad';
import { useRealtime } from '../../services/realtime';
import { colors, type } from '../../theme';
import { formatRub } from '../../utils/format';
import type { ChatMessage, ChatQuote } from '../../workflowTypes';
export default function ChatRoute() {
  const { id } = useLocalSearchParams<{
    id: string;
  }>();
  return <ChatScreen key={id} id={id} />;
}
function ChatScreen({ id }: { id: string }) {
  const { user, refresh } = useAuth();
  const insets = useSafeAreaInsets();
  const { data, error, reload } = useWorkflowLoad(
    async () => {
      const [chat, messages] = await Promise.all([workflows.chat(id), workflows.messages(id)]);
      if (messages.length) await workflows.read(id, messages[messages.length - 1].sequence);
      return { chat, messages };
    },
    [id],
    10000,
  );
  const [text, setText] = useState('');
  const [quote, setQuote] = useState<
    | (ChatQuote & {
        text: string;
      })
    | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [earlier, setEarlier] = useState<ChatMessage[]>([]);
  const key = useRef<{
    text: string;
    id: string;
  } | null>(null);
  const list = useRef<FlatList<ChatMessage>>(null);
  const autoScroll = useRef(true);
  const userScrolled = useRef(false);
  useRealtime('chat.message', (event: { chatId: string }) => {
    if (event.chatId === id) reload();
  });
  useRealtime('chat.closed', () => reload());
  const draft = text.trim();
  const currentQuote = quote?.text === draft ? quote : null;
  const isClient = user?.role === 'client';
  useEffect(() => {
    if (!draft) return;
    let alive = true;
    const timer = setTimeout(() => {
      workflows
        .quote(id, draft)
        .then((result) => {
          if (alive) {
            setQuote({ ...result, text: draft });
            setFailure('');
          }
        })
        .catch((e: Error) => {
          if (alive) setFailure(e.message);
        });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [draft, id]);
  async function send() {
    if (!draft || !currentQuote || busy) return;
    setBusy(true);
    setFailure('');
    try {
      if (!key.current || key.current.text !== draft) key.current = { text: draft, id: Crypto.randomUUID() };
      await workflows.send(id, draft, key.current.id);
      key.current = null;
      autoScroll.current = true;
      setText('');
      setQuote(null);
      reload();
      void refresh();
      setTimeout(() => list.current?.scrollToEnd({ animated: true }), 400);
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function previous() {
    autoScroll.current = false;
    const all = [...earlier, ...(data?.messages || [])];
    if (!all.length) return;
    setBusy(true);
    try {
      const rows = await workflows.messages(id, all[0].sequence);
      if (!rows.length) Alert.alert('Начало переписки', 'Более ранних сообщений нет');
      setEarlier((current) => [...rows, ...current]);
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function close() {
    if (!data) return;
    Alert.alert(
      'Завершить консультацию?',
      'История и оплаченные сообщения сохранятся. Новые сообщения в этот чат отправить не получится.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Завершить',
          onPress: () => {
            void workflows
              .closeChat(id)
              .then(() => reload())
              .catch((e: Error) => setFailure(e.message));
          },
        },
      ],
    );
  }
  const all = [...new Map([...earlier, ...(data?.messages || [])].map((m) => [m.id, m])).values()].sort(
    (a, b) => a.sequence - b.sequence,
  );
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        style={{
          paddingTop: insets.top + 10,
          paddingHorizontal: 18,
          paddingBottom: 14,
          borderBottomWidth: 1,
          borderBottomColor: colors.glassBorder,
        }}
      >
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Pressable accessibilityLabel="Назад" hitSlop={12} onPress={() => router.back()}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={type.headline} numberOfLines={1}>
              {data ? (isClient ? data.chat.operatorName : data.chat.clientName) : 'Переписка'}
            </Text>
            <Text style={[type.caption, { marginTop: 4 }]}>
              {data ? `${formatRub(data.chat.pricePerMessage)} / до 500 символов` : 'Загрузка…'}
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Помощь по переписке"
            onPress={() => router.push({ pathname: '/support', params: { chatId: id } })}
          >
            <Ionicons name="help-circle-outline" size={24} color={colors.textSecondary} />
          </Pressable>
          {data?.chat.status === 'open' && (
            <Pressable accessibilityLabel="Завершить чат" onPress={() => void close()}>
              <Ionicons name="close-circle-outline" size={24} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>
      {(error || failure) && (
        <Text accessibilityRole="alert" style={{ color: colors.danger, padding: 14 }}>
          {failure || error}
        </Text>
      )}
      {!data && <ActivityIndicator color={colors.accent} style={{ padding: 30 }} />}
      <FlatList
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 18, gap: 12 }}
        data={all}
        keyExtractor={(m) => m.id}
        onScrollBeginDrag={() => {
          userScrolled.current = true;
        }}
        onScroll={(e) => {
          if (!userScrolled.current) return;
          const n = e.nativeEvent;
          autoScroll.current = n.contentSize.height - n.layoutMeasurement.height - n.contentOffset.y < 120;
        }}
        scrollEventThrottle={100}
        onContentSizeChange={() => {
          if (autoScroll.current && all.length) list.current?.scrollToEnd({ animated: false });
        }}
        ListHeaderComponent={
          all.length >= 100 ? (
            <Pressable onPress={() => void previous()} disabled={busy}>
              <Text style={[type.callout, { textAlign: 'center', padding: 12 }]}>
                Загрузить ранние сообщения
              </Text>
            </Pressable>
          ) : null
        }
        ListEmptyComponent={
          data ? (
            <Text style={[type.callout, { textAlign: 'center', padding: 20, lineHeight: 22 }]}>
              {isClient
                ? 'Ваше сообщение начнёт консультацию. Стоимость появится под полем ввода.'
                : 'Клиент ещё не написал. Ваши ответы не оплачиваются отдельно.'}
            </Text>
          ) : null
        }
        renderItem={({ item: m }) => (
          <View
            style={{
              alignSelf: m.senderId === user?.id ? 'flex-end' : 'flex-start',
              maxWidth: '90%',
              padding: 14,
              borderRadius: 17,
              backgroundColor: m.senderId === user?.id ? colors.surfaceMuted : colors.bgElevated,
              borderWidth: 1,
              borderColor: colors.glassBorder,
            }}
          >
            <Text selectable style={[type.body, { lineHeight: 23 }]}>
              {m.body}
            </Text>
            <Text style={[type.caption, { marginTop: 8, fontSize: 10 }]}>
              {new Date(m.createdAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
              {m.cost > 0
                ? ` · ${m.units} ед. · ${formatRub(m.cost)}${m.refunded ? ' · возвращено' : ''}`
                : ''}
            </Text>
          </View>
        )}
      />
      {data && (
        <View
          style={{
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 12),
            borderTopWidth: 1,
            borderTopColor: colors.glassBorder,
            backgroundColor: colors.bgElevated,
          }}
        >
          {data.chat.status === 'closed' ? (
            <Text style={[type.callout, { padding: 14, textAlign: 'center' }]}>
              Консультация завершена. История доступна для чтения.
            </Text>
          ) : (
            <>
              <TextInput
                accessibilityLabel="Сообщение"
                placeholder="Напишите сообщение…"
                placeholderTextColor={colors.textTertiary}
                value={text}
                onChangeText={(value) => {
                  setText(value);
                  setFailure('');
                }}
                multiline
                maxLength={65536}
                style={{
                  maxHeight: 150,
                  minHeight: 54,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: colors.glassBorder,
                  borderRadius: 13,
                  color: colors.text,
                  fontSize: 15,
                }}
              />
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingTop: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={type.caption}>
                    {currentQuote
                      ? `${currentQuote.characters} символов · ${currentQuote.units} ед.`
                      : draft
                        ? 'Считаем стоимость…'
                        : 'Пробелы тоже учитываются'}
                  </Text>
                  <Text style={[type.caption, { marginTop: 4 }]}>
                    {isClient ? 'Оплачиваются только ваши сообщения' : 'Ваш ответ бесплатен для клиента'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={!draft || !currentQuote || busy}
                  onPress={() => void send()}
                  style={{
                    padding: 14,
                    borderRadius: 13,
                    backgroundColor: colors.accent,
                    opacity: !draft || !currentQuote || busy ? 0.5 : 1,
                  }}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.bgElevated} />
                  ) : (
                    <Text style={{ color: colors.bgElevated, fontWeight: '600' }}>
                      {isClient && currentQuote
                        ? `Отправить за ${formatRub(currentQuote.cost)}`
                        : 'Отправить'}
                    </Text>
                  )}
                </Pressable>
              </View>
            </>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
