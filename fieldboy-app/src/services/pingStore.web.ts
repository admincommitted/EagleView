import type { DayTotals, Ping, Position } from '@/types/field';

type OwnedPing = Ping & { agentId: string };

let pings: OwnedPing[] = [];
let lastId = 0;

/** In memory only: the web version is for development. */
export const pingStore = {
  add: async (agentId: string, position: Position) => {
    lastId += 1;
    pings = [...pings, { ...position, id: lastId, agentId, isSent: false }];
  },
  waiting: async (agentId: string, limit: number): Promise<Ping[]> =>
    pings.filter((ping) => ping.agentId === agentId && !ping.isSent).slice(0, limit),
  markSent: async (agentId: string, upToId: number) => {
    pings = pings.map((ping) => (ping.agentId === agentId && ping.id <= upToId ? { ...ping, isSent: true } : ping));
  },
  totals: async (agentId: string, since: Date): Promise<DayTotals> => {
    const own = pings.filter((ping) => ping.agentId === agentId);
    return {
      sent: own.filter((ping) => ping.isSent && ping.recordedAt >= since.toISOString()).length,
      waiting: own.filter((ping) => !ping.isSent).length,
    };
  },
  since: async (agentId: string, since: Date): Promise<Ping[]> =>
    pings.filter((ping) => ping.agentId === agentId && ping.recordedAt >= since.toISOString()).reverse(),
  removeOld: async () => {},
};
