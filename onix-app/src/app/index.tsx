import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { GlassBackground } from '../components/GlassBackground';
import { GlassButton } from '../components/GlassButton';
import { useAuth } from '../store/auth';
import { colors, type } from '../theme';
export default function Index() {
  const { user, ready, bootError, retryBoot, signOut } = useAuth();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <GlassBackground />
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (bootError && !user) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
        <GlassBackground />
        <Ionicons name="cloud-offline-outline" size={44} color={colors.textSecondary} />
        <Text style={[type.title, { textAlign: 'center' }]}>Нет связи</Text>
        <Text style={[type.callout, { textAlign: 'center' }]}>{bootError}</Text>
        <GlassButton title="Повторить" style={{ alignSelf: 'stretch', marginTop: 12 }} onPress={retryBoot} />
      </View>
    );
  }
  if (!user) return <Redirect href="/welcome" />;
  if (user.role === 'admin') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
        <GlassBackground />
        <Ionicons name="shield-checkmark-outline" size={44} color={colors.textSecondary} />
        <Text style={[type.title, { textAlign: 'center' }]}>Это аккаунт администратора</Text>
        <Text style={[type.callout, { textAlign: 'center' }]}>
          Управление сервисом — в веб-админке Феникса.
        </Text>
        <GlassButton
          title="Выйти"
          variant="glass"
          style={{ alignSelf: 'stretch', marginTop: 12 }}
          onPress={signOut}
        />
      </View>
    );
  }
  return <Redirect href={user.role === 'client' ? '/client' : '/operator'} />;
}
