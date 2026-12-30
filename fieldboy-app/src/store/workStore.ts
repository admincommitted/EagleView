import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { phoneStorage } from '@/lib/phoneStorage';
import type { FieldTask, Siren } from '@/types/field';

interface WorkState {
  /** kept on the phone: the server tells a task only at the moment it is given */
  task: FieldTask | null;
  siren: Siren | null;
  isConnected: boolean;
  setTask: (task: FieldTask | null) => void;
  setSiren: (siren: Siren | null) => void;
  setConnected: (isConnected: boolean) => void;
  clear: () => void;
}

export const useWorkStore = create<WorkState>()(
  persist(
    (set) => ({
      task: null,
      siren: null,
      isConnected: false,
      setTask: (task) => set({ task }),
      setSiren: (siren) => set({ siren }),
      setConnected: (isConnected) => set({ isConnected }),
      clear: () => set({ task: null, siren: null, isConnected: false }),
    }),
    {
      name: 'field-work',
      storage: phoneStorage<Pick<WorkState, 'task' | 'siren'>>(),
      partialize: ({ task, siren }) => ({ task, siren }),
    },
  ),
);
