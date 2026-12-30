import { useState } from 'react';
import { errorMessage, isLoginEnded } from '@/services/axiosInstance';
import { showToast } from '@/store/toastStore';

/** Runs the work of a button: busy meanwhile, and says what went wrong. Answers whether it worked. */
export function useAction() {
  const [isBusy, setIsBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setIsBusy(true);
    try {
      await work();
      return true;
    } catch (error) {
      if (!isLoginEnded(error)) showToast('error', errorMessage(error));
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  return { isBusy, run };
}
