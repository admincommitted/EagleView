import { useEffect, useState } from 'react';
import { mastersApi } from '@/services/mastersApi';

/** The company branches; empty until they come, and when they cannot be loaded. */
export function useBranchNames() {
  const [branchNames, setBranchNames] = useState<string[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        setBranchNames(await mastersApi.branchNames());
      } catch {
        // the pages work without the list too
      }
    };
    void load();
  }, []);

  return branchNames;
}
