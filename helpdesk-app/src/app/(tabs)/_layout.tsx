import { useEffect, useState } from 'react';
import { Tabs } from 'expo-router/js-tabs';
import { LogOut, RefreshCw } from 'lucide-react-native';
import { View } from 'react-native';
import { LogoutDialog } from '@/components/common/LogoutDialog';
import { Notice } from '@/components/common/Notice';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { TicketListSkeleton } from '@/components/tickets/TicketSkeletons';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { NOTIFICATIONS_REFRESH_MS } from '@/constants/notifications';
import { APP_TABS } from '@/constants/tabs';
import { usePolling } from '@/hooks/usePolling';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import { useNotificationStore } from '@/store/notificationStore';

export default function TabsLayout() {
  const { me, purchase, error, loadMe, clear } = useHelpdeskStore();
  const loadUnread = useNotificationStore((state) => state.loadCount);
  const clearNotifications = useNotificationStore((state) => state.clear);
  const [isAsking, setIsAsking] = useState(false);
  usePolling(loadUnread, NOTIFICATIONS_REFRESH_MS);

  useEffect(() => {
    void loadMe();
    return clear;
  }, [loadMe, clear]);

  // a logout takes this layout away: the next user starts with an empty bell
  useEffect(() => clearNotifications, [clearNotifications]);

  if (!me && error) {
    return (
      <View className="flex-1 justify-center gap-3 bg-background p-6">
        <Notice tone="error">{error}</Notice>
        <Button icon={RefreshCw} onPress={loadMe}>
          <Text>Try again</Text>
        </Button>
        <Button icon={LogOut} variant="ghost" size="sm" onPress={() => setIsAsking(true)}>
          <Text>Log out</Text>
        </Button>
        <LogoutDialog isOpen={isAsking} onClose={() => setIsAsking(false)} />
      </View>
    );
  }
  if (!me) {
    return (
      <View className="flex-1 bg-background">
        <ScreenHeader title="Help Desk" />
        <TicketListSkeleton />
      </View>
    );
  }

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <FloatingTabBar {...props} />}>
      {APP_TABS.map((tab) => (
        <Tabs.Protected key={tab.name} guard={!tab.isFor || tab.isFor(purchase)}>
          <Tabs.Screen name={tab.name} options={{ title: tab.title }} />
        </Tabs.Protected>
      ))}
    </Tabs>
  );
}
