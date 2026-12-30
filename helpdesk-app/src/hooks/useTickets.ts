import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { firstStatusOf } from '@/constants/ticketViews';
import { errorMessage } from '@/services/axiosInstance';
import { helpdeskApi } from '@/services/helpdeskApi';
import type { Ticket, TicketScope } from '@/types/helpdesk';

const TYPING_PAUSE_MS = 400;

interface TicketFilters {
  status: string;
  type: string;
  branch: string;
  search: string;
}

/** A list of tickets with its filters. It loads when the page opens, comes back in sight or a filter changes. */
export function useTickets(scope: TicketScope) {
  const [filters, setFilters] = useState<TicketFilters>({
    status: firstStatusOf(scope),
    type: 'ALL',
    branch: 'ALL',
    search: '',
  });
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    lastRequest.current += 1;
    const request = lastRequest.current;
    try {
      const found = await helpdeskApi.tickets({ scope, ...filters, search: filters.search.trim() });
      // an older, slower answer must not replace a newer one
      if (request !== lastRequest.current) return;
      setTickets(found);
      setError('');
    } catch (failure) {
      if (request === lastRequest.current) setError(errorMessage(failure));
    }
  }, [scope, filters]);

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(load, filters.search ? TYPING_PAUSE_MS : 0);
      return () => clearTimeout(timer);
    }, [load, filters.search]),
  );

  const change = (changes: Partial<TicketFilters>) => {
    // the rows stay while typing; another filter shows the spinner
    if (changes.search === undefined) setTickets(null);
    setFilters((current) => ({ ...current, ...changes }));
  };

  const refresh = async () => {
    setIsRefreshing(true);
    await load();
    setIsRefreshing(false);
  };

  return { tickets, filters, change, error, isRefreshing, refresh };
}
