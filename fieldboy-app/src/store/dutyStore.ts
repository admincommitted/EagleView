import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { phoneStorage } from '@/lib/phoneStorage';
import type { DayTotals, Position } from '@/types/field';

interface DutyState {
  isOnDuty: boolean;
  startedAt: string | null;
  /** the newest position since the duty began */
  lastPosition: Position | null;
  lastSentAt: string | null;
  /** why positions do not reach the office at the moment */
  sendProblem: string;
  totals: DayTotals;
  begin: () => void;
  end: () => void;
}

export const useDutyStore = create<DutyState>()(
  persist(
    (set) => ({
      isOnDuty: false,
      startedAt: null,
      lastPosition: null,
      lastSentAt: null,
      sendProblem: '',
      totals: { sent: 0, waiting: 0 },
      begin: () => set({ isOnDuty: true, startedAt: new Date().toISOString(), lastPosition: null, sendProblem: '' }),
      end: () => set({ isOnDuty: false, startedAt: null, lastPosition: null, sendProblem: '' }),
    }),
    {
      name: 'field-duty',
      storage: phoneStorage<Pick<DutyState, 'isOnDuty' | 'startedAt'>>(),
      partialize: ({ isOnDuty, startedAt }) => ({ isOnDuty, startedAt }),
    },
  ),
);
