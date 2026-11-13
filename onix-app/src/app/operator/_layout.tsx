import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';

import { GlassTabBar, type TabIcons } from '../../components/GlassTabBar';
import { useAuth } from '../../store/auth';
import { colors } from '../../theme';

const ICONS: TabIcons = {
  index: { icon: 'pulse-outline', iconActive: 'pulse' },
  chats: { icon:'chatbubbles-outline',iconActive:'chatbubbles' },
  finance:{icon:'wallet-outline',iconActive:'wallet'},
  profile: { icon: 'person-circle-outline', iconActive: 'person-circle' },
};

export default function OperatorTabs() {
  const { user, ready } = useAuth();
  // Opened directly (reload, deep link, push): wait for the saved session; the splash covers this.
  if (!ready) return null;
  if (!user) return <Redirect href="/welcome" />;
  if (user.role !== 'operator') return <Redirect href="/client" />;

  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} icons={ICONS} />}
      screenOptions={{ headerShown: false, animation: 'shift', sceneStyle: { backgroundColor: colors.bg } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Главная' }} />
      <Tabs.Screen name="chats" options={{title:'Чаты'}}/>
      <Tabs.Screen name="finance" options={{title:'Доход'}}/>
      <Tabs.Screen name="sessions" options={{ href:null }} />
      <Tabs.Screen name="profile" options={{ title: 'Профиль' }} />
    </Tabs>
  );
}
