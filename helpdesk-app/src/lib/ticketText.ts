import { Check, CircleCheckBig, CircleX, Clock, Play, RotateCcw, type LucideIcon } from 'lucide-react-native';
import { LIVE_STATUSES, type TicketStatus } from '@/constants/tickets';
import type { Ticket } from '@/types/helpdesk';

const HOURS_SHOWN_AS_DAYS = 48;

const twoDigits = (value: number) => String(value).padStart(2, '0');
const countOf = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const isLive = (ticket: Ticket) => LIVE_STATUSES.includes(ticket.status);

export const ageText = (days: number) => (days ? countOf(days, 'day') : 'Today');

export const lateText = (hours: number) =>
  hours >= HOURS_SHOWN_AS_DAYS ? countOf(Math.floor(hours / 24), 'day') : countOf(hours, 'hour');

/** 28/12/2026, the same on every phone. */
export function dayOf(value: string) {
  const date = new Date(value);
  return `${twoDigits(date.getDate())}/${twoDigits(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** 28/12/2026 3:10 PM */
export function dayAndTime(value: string) {
  const date = new Date(value);
  const hour = date.getHours();
  return `${dayOf(value)} ${hour % 12 || 12}:${twoDigits(date.getMinutes())} ${hour < 12 ? 'AM' : 'PM'}`;
}

export const isPhoto = (url: string) => /\.(png|jpe?g|gif|webp|bmp)$/i.test(url);

export interface TicketMove {
  status: TicketStatus;
  label: string;
  icon: LucideIcon;
  /** null = the change is made at once, without a dialog */
  dialog: { title: string; text: string; confirmLabel: string; noteLabel: string; noteNeeded?: string } | null;
}

/** What the button of a status change says and asks. Closing means something else once the ticket is resolved. */
export function moveOf(ticket: Ticket, status: TicketStatus): TicketMove {
  const isResolved = ticket.status === 'RESOLVED';
  switch (status) {
    case 'RESOLVED':
      return {
        status,
        label: 'Resolved',
        icon: Check,
        dialog: {
          title: 'Mark as resolved?',
          text: `${ticket.createdByName ?? 'The owner'} is told and can close it or open it again.`,
          confirmLabel: 'Resolved',
          noteLabel: 'What was done',
          noteNeeded: 'Write what was done to resolve it',
        },
      };
    case 'WAITING':
      return {
        status,
        label: 'Waiting',
        icon: Clock,
        dialog: {
          title: 'Put on waiting?',
          text: 'Its time limit stops while it waits.',
          confirmLabel: 'Put on waiting',
          noteLabel: 'What it is waiting for',
          noteNeeded: 'Write what the ticket is waiting for',
        },
      };
    case 'OPEN':
      return {
        status,
        label: isResolved ? 'Not done' : 'Open again',
        icon: RotateCcw,
        dialog: {
          title: 'Open the ticket again?',
          text: 'The person who worked on it is told.',
          confirmLabel: 'Open again',
          noteLabel: 'What is still wrong',
          noteNeeded: 'Write why the ticket is opened again',
        },
      };
    case 'CLOSED':
      return {
        status,
        label: isResolved ? 'Yes, it is done' : 'Close ticket',
        icon: isResolved ? CircleCheckBig : CircleX,
        dialog: {
          title: 'Close the ticket?',
          text: isResolved ? 'The problem is solved.' : 'Use this when the ticket is not needed any more.',
          confirmLabel: 'Close ticket',
          noteLabel: 'Note (optional)',
        },
      };
    case 'IN_PROGRESS':
      return { status, label: 'In Progress', icon: Play, dialog: null };
  }
}
