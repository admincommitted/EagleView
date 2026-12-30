import { useState } from 'react';
import { Bell, ExternalLink, FileText, Ticket, X, type LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { TONES, type Tone } from '@/constants/tones';
import { timeAgo } from '@/lib/dates';
import { openNotification, targetOf, type NotificationTarget } from '@/lib/notificationLink';
import { cn } from '@/lib/utils';
import { useNotificationStore } from '@/store/notificationStore';
import type { AppNotification, NotificationTone } from '@/types/notification';

const TYPE_TONE: Record<NotificationTone, Tone> = { info: 'blue', success: 'green', warning: 'orange', error: 'red' };

const ICONS: Record<Exclude<NotificationTarget, null>, LucideIcon> = {
  ticket: Ticket,
  pdf: FileText,
  web: ExternalLink,
};

export function NotificationRow({ notification }: { notification: AppNotification }) {
  const { markRead, remove } = useNotificationStore();
  const [isOpening, setIsOpening] = useState(false);
  const { title, message, isRead } = notification;
  const target = targetOf(notification);
  const tone = TONES[TYPE_TONE[notification.type] ?? 'blue'];
  const details = [timeAgo(notification.createdAt), notification.sentBy, notification.broadcast && 'to all'];

  const open = async () => {
    if (!isRead) void markRead(notification);
    setIsOpening(true);
    await openNotification(notification);
    setIsOpening(false);
  };

  return (
    <View className={cn('flex-row border-b border-border', !isRead && 'bg-accent/50')}>
      <Pressable
        role="button"
        accessibilityLabel={`${isRead ? '' : 'Unread: '}${title}`}
        disabled={isOpening}
        onPress={open}
        className="flex-1 flex-row gap-2.5 py-2.5 pl-3 active:bg-accent"
      >
        <View className={cn('size-8 items-center justify-center rounded-lg', tone.tint)}>
          {isOpening ? (
            <ActivityIndicator size="small" />
          ) : (
            <Icon as={target ? ICONS[target] : Bell} size={16} className={tone.text} />
          )}
        </View>
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-start gap-1.5">
            <Text className={cn('shrink text-[13px]', isRead ? 'font-medium' : 'font-semibold')}>{title}</Text>
            {!isRead && <View className="mt-1.5 size-2 rounded-full bg-primary" />}
          </View>
          {message !== '' && <Text className="text-xs text-muted-foreground">{message}</Text>}
          <Text className="text-[11px] text-muted-foreground">{details.filter(Boolean).join('  |  ')}</Text>
        </View>
      </Pressable>
      <Button
        variant="ghost"
        size="icon"
        className="mt-1"
        accessibilityLabel={`Remove ${title}`}
        onPress={() => remove(notification)}
      >
        <Icon as={X} size={16} className="text-muted-foreground" />
      </Button>
    </View>
  );
}
