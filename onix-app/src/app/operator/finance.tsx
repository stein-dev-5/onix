import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { GlassCard } from '../../components/GlassCard';
import { GlassInput } from '../../components/GlassInput';
import { GlassButton } from '../../components/GlassButton';
import { useWorkflowLoad } from '../../services/useWorkflowLoad';
import { workflows } from '../../services/workflows';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
import { payoutLabels } from '../../workflowTypes';
import { formatRub } from '../../utils/format';
export default function Finance() {
  const { user } = useAuth();
  const { data, error, reload } = useWorkflowLoad(() => workflows.finance(), [], 15000);
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [bank, setBank] = useState('');
  const [recipient, setRecipient] = useState(user?.name || '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');
  const key = useRef<{
    value: string;
    payload: string;
  } | null>(null);
  async function request() {
    setBusy(true);
    setFailure('');
    setNotice('');
    try {
      const value = Math.round(Number(amount.replace(',', '.')) * 100);
      if (!Number.isFinite(value) || value < 10000) throw Error('Минимальная сумма — 100 ₽');
      const payload = JSON.stringify([value, phone.trim(), bank.trim(), recipient.trim()]);
      if (!key.current || key.current.payload !== payload)
        key.current = { value: Crypto.randomUUID(), payload };
      await workflows.payout({
        requestKey: key.current.value,
        amount: value,
        phone: phone.trim(),
        bank: bank.trim(),
        recipient: recipient.trim(),
      });
      key.current = null;
      setAmount('');
      setNotice('Заявка отправлена. Сумма зарезервирована до решения администратора.');
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen tabs title="Мой доход" subtitle="Начисления, доступная сумма и заявки на выплату">
      {(error || failure) && <Text style={{ color: colors.danger }}>{failure || error}</Text>}
      {notice && <Text style={type.body}>{notice}</Text>}
      {!data ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <>
          <GlassCard padding={24}>
            <Text style={type.caption}>Доступно к выводу</Text>
            <Text style={[type.editorial, { marginTop: 8 }]}>{formatRub(data.finance.available)}</Text>
            <View style={{ gap: 10, marginTop: 24 }}>
              {[
                ['Начислено за всё время', data.finance.earned],
                ['В заявках', data.finance.reserved],
                ['Выплачено', data.finance.paid],
              ].map(([label, value]) => (
                <View
                  key={String(label)}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}
                >
                  <Text style={type.callout}>{label}</Text>
                  <Text style={type.body}>{formatRub(Number(value))}</Text>
                </View>
              ))}
            </View>
            {data.finance.debt > 0 && (
              <Text style={[type.callout, { marginTop: 14 }]}>
                После возвратов требуется урегулирование: {formatRub(data.finance.debt)}. Новые выплаты
                временно недоступны.
              </Text>
            )}
          </GlassCard>
          <GlassCard padding={22}>
            <Text style={type.headline}>Комиссия сервиса</Text>
            <Text style={[type.callout, { marginTop: 10, lineHeight: 22 }]}>
              Новые звонки — {data.fees.calls}%. Новые чаты — {data.fees.chat}%. В доходе выше уже учтена
              комиссия.
            </Text>
          </GlassCard>
          <GlassCard padding={22}>
            <Text style={type.headline}>Заявка на выплату</Text>
            <Text style={[type.callout, { marginTop: 10, lineHeight: 22 }]}>
              От 100 ₽, после проверки анкеты. Администратор проверит заявку и выполнит перевод. Номер карты
              не нужен.
            </Text>
            <View style={{ gap: 13, marginTop: 20 }}>
              <GlassInput
                label="Сумма, ₽"
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
              />
              <GlassInput
                label="Телефон СБП"
                placeholder="+79991234567"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
              <GlassInput label="Банк" value={bank} onChangeText={setBank} />
              <GlassInput label="ФИО получателя" value={recipient} onChangeText={setRecipient} />
              <GlassButton
                title="Отправить заявку"
                loading={busy}
                disabled={data.finance.available < 10000 || busy}
                onPress={() => void request()}
              />
            </View>
          </GlassCard>
          <Text style={type.headline}>История заявок</Text>
          {!data.payouts.length ? (
            <GlassCard>
              <Text style={type.callout}>Здесь появятся ваши заявки и результаты их обработки.</Text>
            </GlassCard>
          ) : (
            data.payouts.map((p) => (
              <GlassCard key={p.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={type.headline}>{formatRub(p.amount)}</Text>
                  <Text style={type.caption}>{payoutLabels[p.status]}</Text>
                </View>
                <Text style={[type.callout, { marginTop: 10 }]}>
                  {new Date(p.createdAt).toLocaleDateString('ru-RU')} · {p.bank}
                </Text>
                {p.note && <Text style={[type.body, { marginTop: 10 }]}>{p.note}</Text>}
                {p.paymentReference && (
                  <Text style={[type.caption, { marginTop: 8 }]}>Перевод: {p.paymentReference}</Text>
                )}
              </GlassCard>
            ))
          )}
        </>
      )}
    </Screen>
  );
}
