export type NotificationTone = 'info' | 'success' | 'warning' | 'error';

/** One line under the bell. The server keeps the read state of a message to all apart for each user. */
export interface AppNotification {
  id: number;
  title: string;
  message: string;
  type: NotificationTone;
  isRead: boolean;
  /** sent to all users */
  broadcast: boolean;
  sentBy: string | null;
  /** a page of EagleView (/helpdesk?ticket=5) or, on EagleView's own alerts, a government page */
  link: string | null;
  createdAt: string;
}

export interface NotificationList {
  data: AppNotification[];
  /** all the unread ones, also those that are not in `data` */
  unreadCount: number;
}
