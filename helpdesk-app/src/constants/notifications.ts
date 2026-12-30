import { targetOf } from '@/lib/notificationLink';
import type { AppNotification } from '@/types/notification';

export const NOTIFICATIONS_REFRESH_MS = 60 * 1000;

interface NotificationFilter {
  value: string;
  label: string;
  shows: (notification: AppNotification) => boolean;
  emptyText: string;
}

export const NOTIFICATION_FILTERS: NotificationFilter[] = [
  { value: 'all', label: 'All', shows: () => true, emptyText: 'No notifications' },
  { value: 'unread', label: 'Unread', shows: ({ isRead }) => !isRead, emptyText: 'Everything is read' },
  {
    value: 'tickets',
    label: 'Tickets',
    shows: (notification) => targetOf(notification) === 'ticket',
    emptyText: 'Nothing about tickets',
  },
];
