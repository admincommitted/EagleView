import { router } from 'expo-router';
import type { SlipKind } from '@/constants/consumables';

export const openSlip = (kind: SlipKind) => router.push({ pathname: '/consumables/slip', params: { kind } });

/** Without a branch the ledger is of all of them. */
export const openLedger = (itemId: number, branch: string) =>
  router.push({ pathname: '/consumables/ledger', params: { itemId, ...(branch ? { branch } : {}) } });
