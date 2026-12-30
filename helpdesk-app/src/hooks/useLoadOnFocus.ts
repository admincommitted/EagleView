import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { errorMessage } from '@/services/axiosInstance';

/**
 * Loads the page's data when it opens and each time it comes back in sight. `fetchData` must stay the same function
 * while it asks for the same thing: with another one, such as for another filter, the data is null until it has come.
 */
export function useLoadOnFocus<Data>(fetchData: () => Promise<Data>) {
  const [loaded, setLoaded] = useState<{ data: Data; by: () => Promise<Data> } | null>(null);
  const [error, setError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    lastRequest.current += 1;
    const request = lastRequest.current;
    try {
      const data = await fetchData();
      // an older, slower answer must not replace a newer one
      if (request !== lastRequest.current) return;
      setLoaded({ data, by: fetchData });
      setError('');
    } catch (failure) {
      if (request === lastRequest.current) setError(errorMessage(failure));
    }
  }, [fetchData]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const refresh = async () => {
    setIsRefreshing(true);
    await load();
    setIsRefreshing(false);
  };

  return { data: loaded?.by === fetchData ? loaded.data : null, error, isRefreshing, refresh };
}
