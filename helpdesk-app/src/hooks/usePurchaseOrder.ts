import { useCallback, useRef, useState } from 'react';
import { router } from 'expo-router';
import type { PoDecision } from '@/constants/purchase';
import { errorMessage } from '@/services/axiosInstance';
import { purchaseApi } from '@/services/purchaseApi';
import { showToast } from '@/store/toastStore';
import { useLoadOnFocus } from './useLoadOnFocus';

type Work = 'decide' | 'resend' | 'remove';

/** One purchase order and what can be done with it. */
export function usePurchaseOrder(id: number) {
  const { data: order, error, isRefreshing, refresh } = useLoadOnFocus(useCallback(() => purchaseApi.order(id), [id]));
  const [busyWith, setBusyWith] = useState<Work | null>(null);
  const isBusy = useRef(false);

  /** Answers whether it worked, so that a typed remark is kept when it did not. */
  const run = async (work: Work, action: () => Promise<string>) => {
    // a second quick tap must not do it twice
    if (isBusy.current) return false;
    isBusy.current = true;
    setBusyWith(work);
    try {
      const done = await action();
      showToast('success', done);
      if (work === 'remove') router.back();
      else await refresh();
      return true;
    } catch (failure) {
      showToast('error', errorMessage(failure));
      // someone else may have decided meanwhile
      await refresh();
      return false;
    } finally {
      isBusy.current = false;
      setBusyWith(null);
    }
  };

  return {
    order,
    error,
    isRefreshing,
    refresh,
    busyWith,
    decide: (status: PoDecision, remarks: string) =>
      run('decide', async () => {
        await purchaseApi.decide(id, { status, remarks: remarks.trim() });
        return status === 'Hold' ? 'PO put on hold' : `PO ${status.toLowerCase()}`;
      }),
    resend: () => run('resend', async () => (await purchaseApi.resend(id)).message),
    remove: () =>
      run('remove', async () => {
        await purchaseApi.deleteOrder(id);
        return 'PO deleted';
      }),
  };
}

export type PoControl = ReturnType<typeof usePurchaseOrder>;
