import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassButton } from '../../components/GlassButton';
import { GlassCard } from '../../components/GlassCard';
import { GlassInput } from '../../components/GlassInput';
import { Screen } from '../../components/Screen';
import { useAuth } from '../../store/auth';
import { colors, type } from '../../theme';
import type { Role } from '../../types';
const ROLES: {
  id: Role;
  title: string;
  text: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'client', title: 'Я клиент', text: 'Найти специалиста и позвонить', icon: 'person-outline' },
  { id: 'operator', title: 'Я специалист', text: 'Консультировать и зарабатывать', icon: 'ribbon-outline' },
];
export default function Register() {
  const { signUp } = useAuth();
  const [role, setRole] = useState<Role>('client');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    if (Array.from(name.trim()).length < 2 || Array.from(name.trim()).length > 80)
      return Alert.alert('Укажите имя от 2 до 80 символов');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return Alert.alert('Проверьте почту');
    if (Array.from(password).length < 6) return Alert.alert('Пароль — минимум 6 символов');
    setLoading(true);
    try {
      await signUp({ role, name: name.trim(), email: email.trim(), password });
      router.replace(role === 'operator' ? '/edit-profile' : '/');
    } catch (e) {
      Alert.alert('Ошибка', (e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen back title="Давайте знакомиться" subtitle="Выберите, как вы будете пользоваться Фениксом">
      <View style={styles.roles}>
        {ROLES.map((r) => {
          const active = r.id === role;
          return (
            <Pressable key={r.id} style={styles.roleCell} onPress={() => setRole(r.id)}>
              <GlassCard
                tinted={active}
                strong={active}
                style={[styles.roleCard, active && styles.activeCard]}
                padding={14}
              >
                <View style={{ gap: 8 }}>
                  <View style={styles.roleTop}>
                    <Ionicons name={r.icon} size={22} color={colors.accent} />
                    <Ionicons
                      name={active ? 'checkmark-circle' : 'ellipse-outline'}
                      size={20}
                      color={active ? colors.accent2 : colors.textTertiary}
                    />
                  </View>
                  <Text style={type.headline}>{r.title}</Text>
                  <Text style={[type.callout, { fontSize: 13 }]}>{r.text}</Text>
                </View>
              </GlassCard>
            </Pressable>
          );
        })}
      </View>

      <GlassCard padding={18}>
        <View style={{ gap: 14 }}>
          <GlassInput
            label="Имя"
            icon="person-outline"
            placeholder="Как к вам обращаться"
            value={name}
            onChangeText={setName}
          />
          <GlassInput
            label="Почта"
            icon="mail-outline"
            placeholder="you@mail.ru"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <GlassInput
            label="Пароль"
            icon="lock-closed-outline"
            placeholder="Минимум 6 символов"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
        </View>
      </GlassCard>

      <GlassButton title="Продолжить" loading={loading} onPress={submit} />
      <Text style={[type.caption, { textAlign: 'center' }]}>
        Продолжая, вы соглашаетесь с условиями сервиса и политикой конфиденциальности
      </Text>
    </Screen>
  );
}
const styles = StyleSheet.create({
  roles: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  roleCell: { flex: 1 },
  roleCard: { flex: 1 },
  activeCard: { borderColor: colors.accent },
  roleTop: { flexDirection: 'row', justifyContent: 'space-between' },
});
