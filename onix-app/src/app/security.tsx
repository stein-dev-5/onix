import { ErrorNotice } from '../components/ErrorNotice';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Screen } from '../components/Screen';
import { GlassCard } from '../components/GlassCard';
import { GlassButton } from '../components/GlassButton';
import { GlassInput } from '../components/GlassInput';
import { workflows } from '../services/workflows';
import { configureNativeCalls } from '../services/nativeCalls';
import { registerForPush } from '../services/push';
import { connectRealtime } from '../services/realtime';
import { getToken } from '../services/http';
import { useAuth } from '../store/auth';
import { type } from '../theme';
export default function Security() {
  const { setUser, signOut } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function change() {
    setError('');
    if (next !== repeat) {
      setError('Новые пароли не совпадают');
      return;
    }
    setBusy(true);
    try {
      const user = await workflows.changePassword(current, next);
      setUser(user);
      const token = getToken();
      if (token) connectRealtime(token);
      await configureNativeCalls(user.id);
      void registerForPush(false);
      setCurrent('');
      setNext('');
      setRepeat('');
      setNotice('Пароль изменён. Остальные устройства вышли из аккаунта.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    Alert.alert('Выйти на всех устройствах?', 'Текущий сеанс тоже будет завершён.', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Выйти',
        onPress: () => {
          setBusy(true);
          void workflows
            .revokeSessions()
            .then(() => signOut())
            .then(() => router.replace('/welcome'))
            .catch((e: Error) => setError(e.message))
            .finally(() => setBusy(false));
        },
      },
    ]);
  }
  return (
    <Screen back title="Безопасность" subtitle="Пароль и доступ к аккаунту">
      <ErrorNotice message={error || undefined} />
      {notice && <Text style={type.body}>{notice}</Text>}
      <GlassCard padding={22}>
        <Text style={type.headline}>Изменить пароль</Text>
        <View style={{ gap: 14, marginTop: 18 }}>
          <GlassInput label="Текущий пароль" secureTextEntry value={current} onChangeText={setCurrent} />
          <GlassInput label="Новый пароль" secureTextEntry value={next} onChangeText={setNext} />
          <GlassInput
            label="Повторите новый пароль"
            secureTextEntry
            value={repeat}
            onChangeText={setRepeat}
          />
          <Text style={[type.caption, { lineHeight: 19 }]}>
            Минимум 8 символов. После изменения остальные устройства потеряют доступ.
          </Text>
          <GlassButton
            title="Изменить пароль"
            loading={busy}
            disabled={busy || !current || next.length < 8 || next !== repeat}
            onPress={() => void change()}
          />
        </View>
      </GlassCard>
      <GlassCard padding={22}>
        <Text style={type.headline}>Устройства</Text>
        <Text style={[type.callout, { lineHeight: 22, marginTop: 10 }]}>
          Если вы входили на чужом устройстве, завершите все сеансы. Активные звонки будут завершены.
        </Text>
        <GlassButton
          title="Выйти на всех устройствах"
          variant="glass"
          style={{ marginTop: 18 }}
          disabled={busy}
          onPress={() => void revoke()}
        />
      </GlassCard>
      <GlassButton title="Обратиться в поддержку" variant="glass" onPress={() => router.push('/support')} />
      <GlassButton
        title="Запросить удаление аккаунта"
        variant="glass"
        onPress={() => router.push({ pathname: '/support', params: { kind: 'account_deletion' } })}
      />
    </Screen>
  );
}
