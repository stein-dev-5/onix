import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { GlassButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { GlassInput } from '../../components/GlassInput';
import { Screen } from '../../components/Screen';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    if (!email.trim() || !password) return Alert.alert('Заполните почту и пароль');
    setLoading(true);
    try {
      await signIn(email, password);
      router.replace('/');
    } catch (e) {
      Alert.alert('Не удалось войти', (e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen back title="Рады видеть вас" subtitle="Войдите в своё пространство поддержки">
      <GlassCard padding={18}>
        <View style={{ gap: 14 }}>
          <GlassInput
            label="Почта"
            icon="mail-outline"
            placeholder="you@mail.ru"
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            value={email}
            onChangeText={setEmail}
          />
          <GlassInput
            label="Пароль"
            icon="lock-closed-outline"
            placeholder="••••••••"
            secureTextEntry
            autoComplete="password"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
          />
        </View>
      </GlassCard>
      <Text
        style={{ color: colors.accent, textAlign: 'right' }}
        onPress={() => router.push('/forgot-password')}
      >
        Забыли пароль?
      </Text>
      <GlassButton title="Войти в кабинет" loading={loading} onPress={submit} />
      <Text style={[type.callout, { textAlign: 'center' }]}>
        Нет аккаунта?{' '}
        <Text
          style={{ color: colors.accent2, fontWeight: '600' }}
          onPress={() => router.replace('/register')}
        >
          Зарегистрироваться
        </Text>
      </Text>
    </Screen>
  );
}
