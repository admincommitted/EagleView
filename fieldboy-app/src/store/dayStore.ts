import { create } from 'zustand';
import { startOfToday } from '@/lib/times';
import { dayLog } from '@/services/dayLog';
import type { DayEvent, DayEventKind } from '@/types/field';
import { useAuthStore } from './authStore';

interface DayState {
  /** today's events, the oldest first; null until they are read */
  events: DayEvent[] | null;
}

export const useDayStore = create<DayState>()(() => ({ events: null }));

export async function readToday() {
  const agentId = useAuthStore.getState().agent?.id;
  if (agentId) useDayStore.setState({ events: await dayLog.since(agentId, startOfToday()) });
}

/** Writes down what happened now. The list is only for the field boy, so a problem here never stops his work. */
export async function noteEvent(kind: DayEventKind, title = '', place = '') {
  const agentId = useAuthStore.getState().agent?.id;
  if (!agentId) return;
  try {
    await dayLog.add(agentId, { kind, title, place, at: new Date().toISOString() });
    await readToday();
  } catch (error) {
    console.warn('The day list could not be written:', error);
  }
}
