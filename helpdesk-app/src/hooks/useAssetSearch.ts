import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { helpdeskApi } from '@/services/helpdeskApi';
import type { DeskAsset } from '@/types/helpdesk';

const TYPING_PAUSE_MS = 400;

/** Finds assets while the user types; with nothing typed, the ones in the user's own name. */
export function useAssetSearch() {
  const [search, setSearch] = useState('');
  const [assets, setAssets] = useState<DeskAsset[]>([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    const find = async () => {
      setIsLoading(true);
      setError('');
      try {
        const found = await helpdeskApi.assets(search.trim());
        if (isCurrent) setAssets(found);
      } catch (failure) {
        if (isCurrent) setError(errorMessage(failure));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    const timer = setTimeout(find, search ? TYPING_PAUSE_MS : 0);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [search]);

  return { search, setSearch, assets, error, isLoading };
}
