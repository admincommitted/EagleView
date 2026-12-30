import { Tabs } from 'expo-router/js-tabs';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';
import { APP_TABS } from '@/constants/tabs';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <FloatingTabBar {...props} />}>
      {APP_TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}
