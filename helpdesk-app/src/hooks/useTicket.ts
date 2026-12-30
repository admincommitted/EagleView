import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';
import { STATUS_TEXT, type TicketStatus } from '@/constants/tickets';
import { errorMessage } from '@/services/axiosInstance';
import { helpdeskApi } from '@/services/helpdeskApi';
import { showToast } from '@/store/toastStore';
import type { PickedFile, TicketChanges, TicketDetail } from '@/types/helpdesk';

type Work = 'comment' | 'take' | 'move' | 'assign' | 'change' | 'removeFile';

/** One ticket and everything that can be done on it. Every action answers with the ticket as it is now. */
export function useTicket(id: number) {
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [error, setError] = useState('');
  const [busyWith, setBusyWith] = useState<Work | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isBusy = useRef(false);
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    if (isBusy.current) return;
    lastRequest.current += 1;
    const request = lastRequest.current;
    try {
      const found = await helpdeskApi.ticket(id);
      if (request !== lastRequest.current) return;
      setTicket(found);
      setError('');
    } catch (failure) {
      if (request === lastRequest.current) setError(errorMessage(failure));
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // someone may have answered while the app was in the background
  useEffect(() => {
    const onChange = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => onChange.remove();
  }, [load]);

  const refresh = async () => {
    setIsRefreshing(true);
    await load();
    setIsRefreshing(false);
  };

  /** Answers whether it worked, so that what was typed is kept when it did not. */
  const run = async (work: Work, action: () => Promise<TicketDetail>, done: string) => {
    // a second quick tap must not do it twice
    if (isBusy.current) return false;
    isBusy.current = true;
    // a load still on its way would bring back the ticket as it was
    lastRequest.current += 1;
    setBusyWith(work);
    try {
      setTicket(await action());
      showToast('success', done);
      return true;
    } catch (failure) {
      showToast('error', errorMessage(failure));
      return false;
    } finally {
      isBusy.current = false;
      setBusyWith(null);
    }
  };

  return {
    ticket,
    error,
    busyWith,
    isRefreshing,
    load,
    refresh,
    // tickets are kept in capitals, as the web writes them
    comment: (text: string, files: PickedFile[]) =>
      run('comment', () => helpdeskApi.comment(id, text.trim().toUpperCase(), files), 'Comment added'),
    take: () => run('take', () => helpdeskApi.assign(id), 'The ticket is with you now'),
    move: (status: TicketStatus, note: string) =>
      run('move', () => helpdeskApi.setStatus(id, status, note.trim().toUpperCase()), `Now ${STATUS_TEXT[status]}`),
    giveTo: (userId: number) => run('assign', () => helpdeskApi.assign(id, userId), 'Ticket given'),
    change: (changes: TicketChanges) => run('change', () => helpdeskApi.changeTicket(id, changes), 'Ticket changed'),
    removeFile: (fileId: number) => run('removeFile', () => helpdeskApi.removeFile(id, fileId), 'File removed'),
  };
}

export type TicketControl = ReturnType<typeof useTicket>;
