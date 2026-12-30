import { router } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { View } from 'react-native';
import { HeaderButton } from '@/components/common/ScreenHeader';
import { Text } from '@/components/ui/text';
import { useNotificationStore } from '@/store/notificationStore';

const MAX_SHOWN = 99;

/** The bell of a page header with the number of unread notifications on it. */
export function NotificationBell() {
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const label = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';
  return (
    <View>
      <HeaderButton icon={Bell} label={label} onPress={() => router.push('/notifications')} />
      {unreadCount > 0 && (
        <View
          pointerEvents="none"
          className="absolute right-0 top-0.5 h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1"
        >
          <Text className="text-[10px] font-bold leading-none text-white">
            {unreadCount > MAX_SHOWN ? `${MAX_SHOWN}+` : unreadCount}
          </Text>
        </View>
      )}
    </View>
  );
}
