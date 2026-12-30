import { create } from 'zustand';
import { errorMessage } from '@/services/axiosInstance';
import { NO_PURCHASE_RIGHTS, purchaseRightsOf, type PurchaseRights } from '@/lib/purchaseRights';
import { authApi } from '@/services/authApi';
import { helpdeskApi } from '@/services/helpdeskApi';
import type { DeskMe, DeskSettings } from '@/types/helpdesk';
import { useAuthStore } from './authStore';
import { showToast } from './toastStore';

interface HelpdeskState {
  me: DeskMe | null;
  /** what the user may do with purchase orders, vendors and assets */
  purchase: PurchaseRights;
  /** why the first load failed */
  error: string;
  loadMe: () => Promise<void>;
  setSettings: (settings: DeskSettings) => void;
  clear: () => void;
}

export const useHelpdeskStore = create<HelpdeskState>()((set, get) => ({
  me: null,
  purchase: NO_PURCHASE_RIGHTS,
  error: '',
  loadMe: async () => {
    const { token, user } = useAuthStore.getState();
    // an answer that arrives after a logout must not reach the next user
    const isSameLogin = () => useAuthStore.getState().token === token;
    set({ error: '' });
    try {
      const [me, rights] = await Promise.all([helpdeskApi.me(), authApi.myRights()]);
      if (isSameLogin()) set({ me, purchase: purchaseRightsOf(rights.role || user?.role || '', rights.permissions) });
    } catch (error) {
      if (!isSameLogin()) return;
      if (get().me) showToast('error', errorMessage(error));
      else set({ error: errorMessage(error) });
    }
  },
  setSettings: (settings) => set((state) => ({ me: state.me && { ...state.me, ...settings } })),
  clear: () => set({ me: null, purchase: NO_PURCHASE_RIGHTS, error: '' }),
}));

export const selectIsIncharge = (state: HelpdeskState) => Boolean(state.me?.incharge);
