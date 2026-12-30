// The same values and words as the web Help Desk (frontend/src/pages/HelpDeskParts/helpdeskText.js).

import type { Tone } from './tones';

export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING' | 'RESOLVED' | 'CLOSED';
export type TicketPriority = 'LOW' | 'NORMAL' | 'URGENT';

export const STATUS_TEXT: Record<TicketStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  WAITING: 'Waiting',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

export const STATUS_TONE: Record<TicketStatus, Tone> = {
  OPEN: 'blue',
  IN_PROGRESS: 'orange',
  WAITING: 'purple',
  RESOLVED: 'green',
  CLOSED: 'grey',
};

export const PRIORITY_TEXT: Record<TicketPriority, string> = { LOW: 'Low', NORMAL: 'Normal', URGENT: 'Urgent' };

export const PRIORITY_OPTIONS: { value: TicketPriority; label: string }[] = [
  { value: 'LOW', label: PRIORITY_TEXT.LOW },
  { value: 'NORMAL', label: PRIORITY_TEXT.NORMAL },
  { value: 'URGENT', label: PRIORITY_TEXT.URGENT },
];

export const LIVE_STATUSES: TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING'];

/** ACTIVE and LIVE are understood by the server: not yet closed, and not yet resolved. */
export const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: 'ACTIVE', label: 'Not closed' },
  { value: 'LIVE', label: 'Pending' },
  { value: 'OPEN', label: STATUS_TEXT.OPEN },
  { value: 'IN_PROGRESS', label: STATUS_TEXT.IN_PROGRESS },
  { value: 'WAITING', label: STATUS_TEXT.WAITING },
  { value: 'RESOLVED', label: STATUS_TEXT.RESOLVED },
  { value: 'CLOSED', label: STATUS_TEXT.CLOSED },
  { value: 'ALL', label: 'All' },
];

export type PurchaseStage = 'REQUESTED' | 'ORDERED' | 'RECEIVED' | 'NOT_APPROVED' | 'CANCELLED';
