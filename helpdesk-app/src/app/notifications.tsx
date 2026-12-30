import { useState } from 'react';
import { BellOff, CheckCheck, Trash2 } from 'lucide-react-native';
import { FlatList, RefreshControl, View } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { FilterChips } from '@/components/common/FilterChips';
import { LoadError } from '@/components/common/LoadError';
import { Notice } from '@/components/common/Notice';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { NotificationRow } from '@/components/notifications/NotificationRow';
import { NotificationsSkeleton } from '@/components/notifications/NotificationsSkeleton';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { NOTIFICATIONS_REFRESH_MS, NOTIFICATION_FILTERS } from '@/constants/notifications';
import { useBottomInset } from '@/hooks/useBottomInset';
import { usePolling } from '@/hooks/usePolling';
import { useNotificationStore } from '@/store/notificationStore';

export default function NotificationsScreen() {
  const { notifications, unreadCount, error, loadList, markAllRead, clearRead } = useNotificationStore();
  const [filterValue, setFilterValue] = useState(NOTIFICATION_FILTERS[0].value);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isMarking, setIsMarking] = useState(false);
  const [isAskingClear, setIsAskingClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const bottomInset = useBottomInset();
  usePolling(loadList, NOTIFICATIONS_REFRESH_MS);

  const filter = NOTIFICATION_FILTERS.find((one) => one.value === filterValue) ?? NOTIFICATION_FILTERS[0];
  const shown = (notifications ?? []).filter(filter.shows);
  const hasRead = (notifications ?? []).some((one) => one.isRead);

  const refresh = async () => {
    setIsRefreshing(true);
    await loadList();
    setIsRefreshing(false);
  };
  const markAll = async () => {
    setIsMarking(true);
    await markAllRead();
    setIsMarking(false);
  };
  const confirmClear = async () => {
    setIsClearing(true);
    await clearRead();
    setIsClearing(false);
    setIsAskingClear(false);
  };

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'} showBack />
      <View className="border-b border-border">
        <FilterChips options={NOTIFICATION_FILTERS} value={filterValue} onChange={setFilterValue} />
        <View className="h-10 flex-row justify-end gap-1 px-2">
          {unreadCount > 0 && (
            <Button icon={CheckCheck} variant="ghost" size="sm" isLoading={isMarking} onPress={markAll}>
              <Text>All read</Text>
            </Button>
          )}
          {hasRead && (
            <Button icon={Trash2} variant="ghost" size="sm" onPress={() => setIsAskingClear(true)}>
              <Text>Clear read</Text>
            </Button>
          )}
        </View>
      </View>
      <FlatList
        data={shown}
        keyExtractor={(notification) => String(notification.id)}
        renderItem={({ item }) => <NotificationRow notification={item} />}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: bottomInset + 12 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
        ListHeaderComponent={
          notifications && error ? (
            <View className="p-3">
              <Notice tone="error">{error}</Notice>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <>
            {!notifications && error !== '' && <LoadError error={error} onRetry={refresh} />}
            {!notifications && !error && <NotificationsSkeleton />}
            {notifications && <EmptyMessage icon={BellOff} text={filter.emptyText} />}
          </>
        }
      />
      <ConfirmDialog
        isOpen={isAskingClear}
        title="Remove the read ones?"
        text="All the notifications you have read go from your list, on the web too."
        confirmLabel="Remove"
        confirmIcon={Trash2}
        isBusy={isClearing}
        onConfirm={confirmClear}
        onCancel={() => setIsAskingClear(false)}
      />
    </View>
  );
}
