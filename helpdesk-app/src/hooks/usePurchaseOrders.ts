import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { ANY } from '@/constants/purchase';
import { errorMessage } from '@/services/axiosInstance';
import { purchaseApi } from '@/services/purchaseApi';
import type { PoPage } from '@/types/purchase';

const TYPING_PAUSE_MS = 400;
// the sizes the server knows; reaching the end of the list asks for the next one
const LIST_SIZES = [25, 50, 100, 200, 500];

interface PoFilters {
  search: string;
  status: string;
  branch: string;
}

/** The purchase orders with their filters, newest first. They load again when the page comes back in sight. */
export function usePurchaseOrders(firstStatus: string) {
  const [filters, setFilters] = useState<PoFilters>({ search: '', status: firstStatus, branch: ANY });
  const [listSize, setListSize] = useState(LIST_SIZES[0]);
  const [found, setFound] = useState<PoPage | null>(null);
  const [error, setError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    lastRequest.current += 1;
    const request = lastRequest.current;
    try {
      const page = await purchaseApi.orders({
        ...filters,
        search: filters.search.trim() || undefined,
        page: 1,
        pageSize: listSize,
      });
      // an older, slower answer must not replace a newer one
      if (request !== lastRequest.current) return;
      setFound(page);
      setError('');
    } catch (failure) {
      if (request === lastRequest.current) setError(errorMessage(failure));
    }
  }, [filters, listSize]);

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(load, filters.search ? TYPING_PAUSE_MS : 0);
      return () => clearTimeout(timer);
    }, [load, filters.search]),
  );

  const change = (changes: Partial<PoFilters>) => {
    // the cards stay while typing; another filter shows the skeleton
    if (changes.search === undefined) setFound(null);
    setListSize(LIST_SIZES[0]);
    setFilters((current) => ({ ...current, ...changes }));
  };

  const refresh = async () => {
    setIsRefreshing(true);
    await load();
    setIsRefreshing(false);
  };

  const shown = found?.rows.length ?? 0;
  const nextSize = LIST_SIZES.find((size) => size > shown);
  const hasMore = found !== null && found.total > shown && nextSize !== undefined;
  const loadMore = () => {
    if (hasMore && !error) setListSize(nextSize);
  };

  return {
    orders: found?.rows ?? null,
    total: found?.total,
    filters,
    change,
    error,
    isRefreshing,
    refresh,
    hasMore,
    loadMore,
  };
}
