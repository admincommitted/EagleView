import type { DayEvent } from '@/types/field';

type OwnedEvent = DayEvent & { agentId: string };

let events: OwnedEvent[] = [];

/** In memory only: the web version is for development. */
export const dayLog = {
  add: async (agentId: string, event: Omit<DayEvent, 'id'>) => {
    events = [...events, { ...event, id: events.length + 1, agentId }];
  },
  since: async (agentId: string, since: Date): Promise<DayEvent[]> =>
    events.filter((event) => event.agentId === agentId && event.at >= since.toISOString()),
};
