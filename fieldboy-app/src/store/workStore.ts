import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { phoneStorage } from '@/lib/phoneStorage';
import type { FieldTask, Siren, TaskReport } from '@/types/field';

interface WorkState {
  /** kept on the phone, so that it shows without internet too */
  task: FieldTask | null;
  /** still to be told to the office, the oldest first */
  reports: TaskReport[];
  siren: Siren | null;
  isConnected: boolean;
  setTask: (task: FieldTask | null) => void;
  addReport: (report: TaskReport) => void;
  dropReport: (report: TaskReport) => void;
  setSiren: (siren: Siren | null) => void;
  setConnected: (isConnected: boolean) => void;
  clear: () => void;
}

export const useWorkStore = create<WorkState>()(
  persist(
    (set) => ({
      task: null,
      reports: [],
      siren: null,
      isConnected: false,
      setTask: (task) => set({ task }),
      addReport: (report) => set(({ reports }) => ({ reports: [...reports, report] })),
      dropReport: (report) => set(({ reports }) => ({ reports: reports.filter((other) => other !== report) })),
      setSiren: (siren) => set({ siren }),
      setConnected: (isConnected) => set({ isConnected }),
      clear: () => set({ task: null, reports: [], siren: null, isConnected: false }),
    }),
    {
      name: 'field-work',
      storage: phoneStorage<Pick<WorkState, 'task' | 'reports' | 'siren'>>(),
      partialize: ({ task, reports, siren }) => ({ task, reports, siren }),
    },
  ),
);
