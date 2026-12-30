// The same values as the web's Purchase Management (frontend/src/pages/PurchaseParts/purchaseFormat.js).

import type { Tone } from './tones';

export type PoStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'Rejected' | 'Hold';
/** What a status is called in the app, and its colour. */
export const PO_STATUS_LOOK: Record<PoStatus, { text: string; tone: Tone }> = {
  Draft: { text: 'Draft', tone: 'grey' },
  'Pending Approval': { text: 'Pending', tone: 'orange' },
  Approved: { text: 'Approved', tone: 'green' },
  Rejected: { text: 'Rejected', tone: 'red' },
  Hold: { text: 'On hold', tone: 'purple' },
};

export type PoDecision = Extract<PoStatus, 'Approved' | 'Rejected' | 'Hold'>;
export type PoPriority = 'Normal' | 'Urgent';

export const ANY = 'All';

export const PO_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: ANY, label: 'All' },
  { value: 'Pending Approval', label: 'Pending' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Hold', label: 'On hold' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Draft', label: 'Draft' },
];

export const PO_CATEGORIES = ['IT Assets', 'Office Supplies', 'Warehouse Material', 'Vehicle Spares', 'General Admin'];

export const PO_PRIORITY_OPTIONS: { value: PoPriority; label: string }[] = [
  { value: 'Normal', label: 'Normal' },
  { value: 'Urgent', label: 'Urgent' },
];

/** Offered when the branches cannot be loaded. */
export const DEFAULT_BRANCH = 'Head Office';
