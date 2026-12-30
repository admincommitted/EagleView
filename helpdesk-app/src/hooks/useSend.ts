import { useRef, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { showToast } from '@/store/toastStore';

/** Sends one thing at a time to the server and tells the user how it went; `busyWith` is what is being sent. */
export function useSend<Kind extends string>() {
  const [busyWith, setBusyWith] = useState<Kind | null>(null);
  // a second quick tap must not send it twice
  const isBusy = useRef(false);

  /** `work` answers what to tell the user. True when it worked. */
  const send = async (kind: Kind, work: () => Promise<string>) => {
    if (isBusy.current) return false;
    isBusy.current = true;
    setBusyWith(kind);
    try {
      showToast('success', await work());
      return true;
    } catch (error) {
      showToast('error', errorMessage(error));
      return false;
    } finally {
      isBusy.current = false;
      setBusyWith(null);
    }
  };

  return { busyWith, send };
}
