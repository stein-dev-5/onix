import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';

import { GlassTabBar, type TabIcons } from '../../components/GlassTabBar';
import { useAuth } from '../../store/auth';
import { colors } from '../../theme';

const ICONS: TabIcons = {
  index: { icon: 'pulse-outline', iconActive: 'pulse' },
  sessions: { icon: 'time-outline', iconActive: 'time' },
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
      <Tabs.Screen name="sessions" options={{ title: 'Сессии' }} />
      <Tabs.Screen name="profile" options={{ title: 'Профиль' }} />
    </Tabs>
  );
}
