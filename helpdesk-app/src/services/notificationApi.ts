import type { NotificationList } from '@/types/notification';
import axiosInstance from './axiosInstance';

const LIST_LIMIT = 100;

/** The same /api/notifications calls as the bell of the web. */
export const notificationApi = {
  list: async () =>
    (await axiosInstance.get<NotificationList>('/notifications', { params: { limit: LIST_LIMIT } })).data,
  unreadCount: async () =>
    (await axiosInstance.get<NotificationList>('/notifications', { params: { limit: 1 } })).data.unreadCount,
  markRead: async (id: number) => {
    await axiosInstance.put(`/notifications/${id}/read`);
  },
  markAllRead: async () => {
    await axiosInstance.put('/notifications/read-all');
  },
  remove: async (id: number) => {
    await axiosInstance.delete(`/notifications/${id}`);
  },
  /** removes the read ones and answers how many they were */
  clearRead: async () => (await axiosInstance.delete<{ removed: number }>('/notifications/clear-read')).data.removed,
};
