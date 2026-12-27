import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useAuth } from '../store/auth';
import { workflows } from '../services/workflows';
import * as api from '../services/api';
import { useWorkflowLoad } from '../services/useWorkflowLoad';
import { useRealtime } from '../services/realtime';
import { Screen, SectionTitle } from './Screen';
import { GlassCard } from './GlassCard';
import { GlassButton } from './GlassButton';
import { Avatar } from './Avatar';
import { colors, type } from '../theme';
import { formatRub } from '../utils/format';
export function ChatInbox() {
  const { user } = useAuth();
  const { data, error, reload } = useWorkflowLoad(
    async () => ({
      threads: await workflows.chats(),
      operators: user?.role === 'client' ? (await api.listOperators()).filter((o) => o.acceptsChat) : [],
    }),
    [user?.role],
    10000,
  );
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState('');
  useRealtime('chat.message', () => reload());
  useRealtime('chat.closed', () => reload());
  async function open(id: string) {
    setBusy(id);
    setFailure('');
    try {
      const chat = await workflows.createChat(id);
      router.push({ pathname: '/chat/[id]', params: { id: chat.id } });
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy('');
    }
  }
  return (
    <Screen
      tabs
      title="Чаты"
      subtitle={
        user?.role === 'operator'
          ? 'Сообщения клиентов и ваши ответы'
          : 'Консультации в переписке, без звонка'
      }
    >
      {(error || failure) && <Text style={{ color: colors.danger }}>{failure || error}</Text>}
      {!data ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <>
          <SectionTitle>Мои переписки</SectionTitle>
          {data.threads.length ? (
            data.threads.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.id } })}
              >
                <GlassCard padding={18}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <Avatar name={user?.role === 'client' ? c.operatorName : c.clientName} size={48} />
                    <View style={{ flex: 1, gap: 5 }}>
                      <Text style={type.headline}>
                        {user?.role === 'client' ? c.operatorName : c.clientName}
                      </Text>
                      <Text style={type.caption}>
                        {c.status === 'closed'
                          ? 'Консультация завершена'
                          : `${formatRub(c.pricePerMessage)} / до 500 символов`}
                      </Text>
                    </View>
                    {c.unread > 0 && (
                      <Text
                        style={{
                          color: colors.bgElevated,
                          backgroundColor: colors.accent,
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                          borderRadius: 12,
                        }}
                      >
                        {c.unread}
                      </Text>
                    )}
                  </View>
                </GlassCard>
              </Pressable>
            ))
          ) : (
            <GlassCard>
              <Text style={type.callout}>
                {user?.role === 'operator'
                  ? 'Здесь появятся обращения клиентов. Приём чатов и тариф включаются в разделе «Моя практика».'
                  : 'Здесь будут ваши переписки. Выберите специалиста ниже.'}
              </Text>
            </GlassCard>
          )}
          {user?.role === 'client' && (
            <>
              <SectionTitle>Специалисты для переписки</SectionTitle>
              <Text style={[type.callout, { lineHeight: 22 }]}>
                Оплачиваются ваши сообщения: до 500 символов — одна единица тарифа. Ответы специалиста
                бесплатны. Сумма видна перед отправкой.
              </Text>
              {!data.operators.length ? (
                <GlassCard>
                  <Text style={type.callout}>
                    Проверенные специалисты появятся здесь, когда включат консультации в чате.
                  </Text>
                </GlassCard>
              ) : (
                data.operators.map((op) => (
                  <GlassCard key={op.id} padding={20}>
                    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                      <Avatar name={op.name} uri={op.avatarUri} size={50} />
                      <View style={{ flex: 1 }}>
                        <Text style={type.headline}>{op.name}</Text>
                        <Text style={[type.caption, { marginTop: 5 }]}>
                          {op.online ? 'Принимает сообщения' : 'Сейчас не принимает'} · анкета проверена
                        </Text>
                      </View>
                    </View>
                    <Text style={[type.body, { marginTop: 14 }]}>
                      {formatRub(op.pricePerMessage || 0)} / до 500 символов
                    </Text>
                    <GlassButton
                      title="Открыть чат"
                      icon="chatbubble-outline"
                      loading={busy === op.id}
                      disabled={!op.online || !!busy}
                      variant="glass"
                      style={{ marginTop: 15 }}
                      onPress={() => void open(op.id)}
                    />
                  </GlassCard>
                ))
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
