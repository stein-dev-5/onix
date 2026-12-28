import { ErrorNotice } from '../../components/ErrorNotice';
import { useState } from 'react';
import { Text } from 'react-native';
import { Screen } from '../../components/Screen';
import { GlassInput } from '../../components/GlassInput';
import { GlassButton } from '../../components/GlassButton';
import { workflows } from '../../services/workflows';
import { type } from '../../theme';
export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function submit() {
    setBusy(true);
    setError('');
    try {
      const r = await workflows.reset(email.trim());
      setNotice(r.message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen back title="Восстановить доступ" subtitle="Письмо со ссылкой на новый пароль">
      <ErrorNotice message={error || undefined} />
      {notice && <Text style={type.body}>{notice}</Text>}
      <GlassInput
        label="Почта аккаунта"
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />
      <GlassButton
        title="Получить ссылку"
        loading={busy}
        disabled={busy || !email.trim()}
        onPress={() => void submit()}
      />
      <Text style={[type.callout, { lineHeight: 22 }]}>
        Ссылка действует 30 минут и используется один раз. Откроется в браузере, где вы сможете задать новый
        пароль.
      </Text>
    </Screen>
  );
}
