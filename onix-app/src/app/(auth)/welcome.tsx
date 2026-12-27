import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { GlassButton } from '../../components/GlassButton';
import { PhoenixMark } from '../../components/PhoenixMark';
import { Screen } from '../../components/Screen';
import { colors, type } from '../../theme';
export default function Welcome() {
  return (
    <Screen contentStyle={{ gap: 28 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 6 }}>
        <PhoenixMark size={38} background={false} />
        <Text style={[type.headline, { letterSpacing: 1 }]}>Феникс</Text>
      </View>
      <View
        style={{
          backgroundColor: colors.sageSoft,
          borderRadius: 26,
          padding: 26,
          overflow: 'hidden',
          minHeight: 290,
          justifyContent: 'center',
        }}
      >
        <Text style={[type.eyebrow, { marginBottom: 22 }]}>ПОДДЕРЖКА В ВАШЕМ ТЕМПЕ</Text>
        <Text style={[type.editorial, { fontSize: 43, lineHeight: 47 }]}>Можно просто{'\n'}поговорить.</Text>
        <Text style={[type.callout, { lineHeight: 22, marginTop: 18, maxWidth: 240 }]}>
          Не обязательно справляться в одиночку. Здесь есть с кем разделить то, что волнует.
        </Text>
      </View>
      <View style={{ gap: 20 }}>
        {[
          {
            icon: 'heart-outline' as const,
            title: 'Человек на другой стороне',
            text: 'Выбирайте специалиста по опыту и тому, что важно вам.',
          },
          {
            icon: 'call-outline' as const,
            title: 'Голосом или по видео',
            text: 'Разговаривайте так, как вам комфортнее.',
          },
          {
            icon: 'time-outline' as const,
            title: 'Только время разговора',
            text: 'Цена видна заранее. Без подписки и пакетов.',
          },
        ].map((item) => (
          <View key={item.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 13,
                backgroundColor: colors.surfaceMuted,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name={item.icon} size={21} color={colors.accent2} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={type.headline}>{item.title}</Text>
              <Text style={[type.callout, { fontSize: 13, lineHeight: 20 }]}>{item.text}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={{ gap: 11 }}>
        <GlassButton
          title="Начать знакомство"
          icon="arrow-forward"
          onPress={() => router.push('/register')}
        />
        <GlassButton title="У меня уже есть аккаунт" variant="glass" onPress={() => router.push('/login')} />
      </View>
    </Screen>
  );
}
