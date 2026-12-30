import { useEffect, useState } from 'react';
import { startOfToday } from '@/lib/times';
import { pingStore } from '@/services/pingStore';
import { useDutyStore } from '@/store/dutyStore';
import type { Ping } from '@/types/field';

/** Today's positions, the newest first; null until they are read. Read again when one is added or sent. */
export function useTodayPings(agentId: string) {
  const totals = useDutyStore((state) => state.totals);
  const [pings, setPings] = useState<Ping[] | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      const read = await pingStore.since(agentId, startOfToday());
      if (isCurrent) setPings(read);
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, [agentId, totals]);

  return pings;
}
