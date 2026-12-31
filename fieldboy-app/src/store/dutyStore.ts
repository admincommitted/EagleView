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
  /** no way to the office now: the positions wait on the phone and the duty goes on */
  hasNoInternet: boolean;
  /** the office has not heard yet that the duty ended */
  mustTellEnd: boolean;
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
      hasNoInternet: false,
      mustTellEnd: false,
      totals: { sent: 0, waiting: 0 },
      begin: () =>
        set({
          isOnDuty: true,
          startedAt: new Date().toISOString(),
          lastPosition: null,
          sendProblem: '',
          mustTellEnd: false,
        }),
      end: () =>
        set(({ isOnDuty, mustTellEnd }) => ({
          isOnDuty: false,
          startedAt: null,
          lastPosition: null,
          sendProblem: '',
          mustTellEnd: isOnDuty || mustTellEnd,
        })),
    }),
    {
      name: 'field-duty',
      storage: phoneStorage<Pick<DutyState, 'isOnDuty' | 'startedAt' | 'mustTellEnd'>>(),
      partialize: ({ isOnDuty, startedAt, mustTellEnd }) => ({ isOnDuty, startedAt, mustTellEnd }),
    },
  ),
);
