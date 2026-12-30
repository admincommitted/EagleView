import { create } from 'zustand';
import { errorMessage } from '@/services/axiosInstance';
import { notificationApi } from '@/services/notificationApi';
import type { AppNotification } from '@/types/notification';
import { useAuthStore } from './authStore';
import { showToast } from './toastStore';

interface NotificationState {
  /** null until the page has been opened */
  notifications: AppNotification[] | null;
  unreadCount: number;
  /** why the last loading of the list failed */
  error: string;
  /** only the number on the bell */
  loadCount: () => Promise<void>;
  loadList: () => Promise<void>;
  markRead: (notification: AppNotification) => Promise<void>;
  markAllRead: () => Promise<void>;
  remove: (notification: AppNotification) => Promise<void>;
  clearRead: () => Promise<void>;
  clear: () => void;
}

const EMPTY = { notifications: null, unreadCount: 0, error: '' };
const asRead = (notification: AppNotification) => ({ ...notification, isRead: true });

export const useNotificationStore = create<NotificationState>()((set, get) => {
  // goes up with each change, so that an answer asked for before the change does not undo it
  let version = 0;

  const isStillAsked = (asked: number, token: string | null) =>
    asked === version && useAuthStore.getState().token === token;

  /** Tells the server, then changes the list here; a refusal is shown and leaves it as it was. */
  const change = async (
    send: () => Promise<unknown>,
    next: (state: NotificationState) => Partial<NotificationState>,
  ) => {
    const { token } = useAuthStore.getState();
    try {
      await send();
      if (useAuthStore.getState().token !== token) return;
      version += 1;
      set(next);
    } catch (error) {
      showToast('error', errorMessage(error));
    }
  };

  const lessOne = (state: NotificationState, notification: AppNotification) =>
    notification.isRead ? state.unreadCount : Math.max(0, state.unreadCount - 1);

  return {
    ...EMPTY,
    loadCount: async () => {
      const asked = version;
      const { token } = useAuthStore.getState();
      try {
        const unreadCount = await notificationApi.unreadCount();
        if (isStillAsked(asked, token)) set({ unreadCount });
      } catch {
        // the bell keeps its number until the next time
      }
    },
    loadList: async () => {
      const asked = version;
      const { token } = useAuthStore.getState();
      try {
        const { data, unreadCount } = await notificationApi.list();
        if (isStillAsked(asked, token)) set({ notifications: data, unreadCount, error: '' });
      } catch (error) {
        if (isStillAsked(asked, token)) set({ error: errorMessage(error) });
      }
    },
    markRead: (notification) =>
      change(
        () => notificationApi.markRead(notification.id),
        (state) => ({
          notifications: state.notifications?.map((one) => (one.id === notification.id ? asRead(one) : one)) ?? null,
          unreadCount: lessOne(state, notification),
        }),
      ),
    markAllRead: () =>
      change(notificationApi.markAllRead, (state) => ({
        notifications: state.notifications?.map(asRead) ?? null,
        unreadCount: 0,
      })),
    remove: (notification) =>
      change(
        () => notificationApi.remove(notification.id),
        (state) => ({
          notifications: state.notifications?.filter((one) => one.id !== notification.id) ?? null,
          unreadCount: lessOne(state, notification),
        }),
      ),
    clearRead: async () => {
      await change(notificationApi.clearRead, (state) => ({
        notifications: state.notifications?.filter((one) => !one.isRead) ?? null,
      }));
      // older ones may take the free places
      await get().loadList();
    },
    clear: () => {
      version += 1;
      set(EMPTY);
    },
  };
});
