import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { GlassButton } from '../../components/GlassButton';
import { PhoenixMark } from '../../components/PhoenixMark';
import { Screen } from '../../components/Screen';
import { type } from '../../theme';
export default function Welcome() {
  return (
    <Screen contentStyle={{ gap: 28 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 6 }}>
        <PhoenixMark size={38} background={false} />
        <Text style={[type.headline, { letterSpacing: 1 }]}>Феникс</Text>
      </View>
      <View style={{ gap: 12, marginTop: 32 }}>
        <Text style={type.largeTitle}>Вход в кабинет</Text>
        <Text style={type.callout}>
          При регистрации выберите, хотите вы получать консультации или проводить их.
        </Text>
      </View>
      <View style={{ gap: 11 }}>
        <GlassButton
          title="Зарегистрироваться"
          icon="arrow-forward"
          onPress={() => router.push('/register')}
        />
        <GlassButton title="Войти" variant="glass" onPress={() => router.push('/login')} />
      </View>
    </Screen>
  );
}
