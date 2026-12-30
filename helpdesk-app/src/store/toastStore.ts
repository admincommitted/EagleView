import { create } from 'zustand';

export type ToastTone = 'success' | 'error';

interface ToastState {
  toast: { id: number; tone: ToastTone; text: string } | null;
  show: (tone: ToastTone, text: string) => void;
  hide: () => void;
}

export const useToastStore = create<ToastState>()((set, get) => ({
  toast: null,
  show: (tone, text) => set({ toast: { id: (get().toast?.id ?? 0) + 1, tone, text } }),
  hide: () => set({ toast: null }),
}));

export const showToast = (tone: ToastTone, text: string) => useToastStore.getState().show(tone, text);
