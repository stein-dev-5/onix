import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Screen } from '../components/Screen';
import { GlassCard } from '../components/GlassCard';
import { GlassButton } from '../components/GlassButton';
import { GlassInput } from '../components/GlassInput';
import { ChipRow } from '../components/Controls';
import { workflows } from '../services/workflows';
import { useWorkflowLoad } from '../services/useWorkflowLoad';
import { useRealtime } from '../services/realtime';
import { ticketLabels, type SupportTicket } from '../workflowTypes';
import { colors, type } from '../theme';
export default function SupportRoute() {
  const params = useLocalSearchParams<{
    id?: string;
    kind?: string;
    chatId?: string;
  }>();
  return (
    <SupportDesk
      key={`${params.id || ''}:${params.kind || ''}:${params.chatId || ''}`}
      initialId={params.id || ''}
      initialKind={params.kind || 'general'}
      chatId={params.chatId}
    />
  );
}
function SupportDesk({
  initialId,
  initialKind,
  chatId,
}: {
  initialId: string;
  initialKind: string;
  chatId?: string;
}) {
  const [selected, setSelected] = useState(initialId);
  const { data, error, reload } = useWorkflowLoad(() => workflows.tickets(), [], 15000);
  const [subject, setSubject] = useState(
    initialKind === 'account_deletion' ? 'Удаление аккаунта' : chatId ? 'Вопрос по оплате чата' : '',
  );
  const [kind, setKind] = useState<SupportTicket['kind']>(
    initialKind === 'account_deletion' ? 'account_deletion' : chatId ? 'billing' : 'general',
  );
  const [body, setBody] = useState(chatId ? `Чат: ${chatId}\n\n` : '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  useRealtime('support.reply', () => reload());
  async function create() {
    setBusy(true);
    setFailure('');
    try {
      const result = await workflows.createTicket(subject, kind, body);
      setSelected(result.id);
      setBody('');
      setSubject('');
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (selected)
    return (
      <Conversation
        key={selected}
        id={selected}
        back={() => {
          setSelected('');
          reload();
        }}
      />
    );
  return (
    <Screen back title="Поддержка" subtitle="Ответ и история останутся в вашем обращении">
      {(error || failure) && <Text style={{ color: colors.danger }}>{failure || error}</Text>}
      <GlassCard padding={22}>
        <Text style={type.headline}>Новое обращение</Text>
        <View style={{ gap: 14, marginTop: 18 }}>
          <ChipRow
            value={kind}
            onChange={setKind}
            items={[
              { id: 'general', label: 'Общий вопрос' },
              { id: 'billing', label: 'Оплата' },
              { id: 'technical', label: 'Не работает' },
              { id: 'account_deletion', label: 'Удаление аккаунта' },
            ]}
          />
          <GlassInput label="Тема" value={subject} onChangeText={setSubject} maxLength={120} />
          <GlassInput label="Опишите вопрос" value={body} onChangeText={setBody} multiline maxLength={6000} />
          {kind === 'account_deletion' && (
            <Text style={[type.callout, { lineHeight: 21 }]}>
              Поддержка проверит незавершённые консультации и остаток средств, затем обработает запрос.
              Отправка обращения сама по себе не удаляет аккаунт.
            </Text>
          )}
          <GlassButton
            title="Отправить обращение"
            loading={busy}
            disabled={busy || subject.trim().length < 3 || body.trim().length < 3}
            onPress={() => void create()}
          />
        </View>
      </GlassCard>
      <Text style={type.headline}>Мои обращения</Text>
      {!data ? (
        <ActivityIndicator color={colors.accent} />
      ) : data.length ? (
        data.map((t) => (
          <Pressable key={t.id} onPress={() => setSelected(t.id)}>
            <GlassCard>
              <Text style={type.headline}>{t.subject}</Text>
              <Text style={[type.caption, { marginTop: 8 }]}>
                {ticketLabels[t.status]} · {new Date(t.updatedAt).toLocaleDateString('ru-RU')}
              </Text>
            </GlassCard>
          </Pressable>
        ))
      ) : (
        <GlassCard>
          <Text style={type.callout}>У вас пока нет обращений.</Text>
        </GlassCard>
      )}
    </Screen>
  );
}
function Conversation({ id, back }: { id: string; back: () => void }) {
  const { data, error, reload } = useWorkflowLoad(() => workflows.ticket(id), [id], 10000);
  const [body, setBody] = useState('');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  useRealtime('support.reply', (event: { id: string }) => {
    if (event.id === id) reload();
  });
  async function send() {
    setBusy(true);
    setFailure('');
    try {
      await workflows.reply(id, body);
      setBody('');
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen
      title={data?.ticket.subject || 'Обращение'}
      subtitle={data ? ticketLabels[data.ticket.status] : undefined}
    >
      <GlassButton title="Все обращения" icon="arrow-back" variant="glass" onPress={back} />
      {(error || failure) && <Text style={{ color: colors.danger }}>{failure || error}</Text>}
      {!data ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        data.messages.map((m) => (
          <GlassCard key={m.id} tinted={m.role !== 'admin'}>
            <Text style={type.caption}>
              {m.role === 'admin' ? 'Поддержка' : 'Вы'} · {new Date(m.createdAt).toLocaleString('ru-RU')}
            </Text>
            <Text selectable style={[type.body, { marginTop: 10, lineHeight: 23 }]}>
              {m.body}
            </Text>
          </GlassCard>
        ))
      )}
      <GlassInput label="Ваш ответ" multiline maxLength={6000} value={body} onChangeText={setBody} />
      <GlassButton
        title={data?.ticket.status === 'closed' ? 'Открыть обращение снова и отправить' : 'Отправить ответ'}
        loading={busy}
        disabled={busy || !body.trim()}
        onPress={() => void send()}
      />
      <GlassButton title="В кабинет" variant="glass" onPress={() => router.replace('/')} />
    </Screen>
  );
}
