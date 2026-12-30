import type { Tone } from '@/constants/tones';
import type { DeskMe, Ticket, TicketScope } from '@/types/helpdesk';
import { isLive } from './ticketText';

/** A number at the top of Home. Pressing it shows its tickets below. */
export interface TicketCount {
  key: string;
  label: string;
  tone: Tone;
  isAlert?: boolean;
  counts: (ticket: Ticket) => boolean;
}

/** The first one is chosen when Home opens. */
export function ticketCountsFor(me: DeskMe, scope: TicketScope): TicketCount[] {
  const waiting: TicketCount = {
    key: 'waiting',
    label: 'Waiting',
    tone: 'purple',
    counts: (ticket) => ticket.status === 'WAITING',
  };
  if (scope === 'mine') {
    return [
      { key: 'active', label: 'Not closed', tone: 'blue', counts: () => true },
      waiting,
      { key: 'resolved', label: 'To confirm', tone: 'green', counts: (ticket) => ticket.status === 'RESOLVED' },
    ];
  }
  const withMe: TicketCount = {
    key: 'withMe',
    label: 'With me',
    tone: 'teal',
    counts: (ticket) => ticket.assignedToId === me.id,
  };
  return [
    { key: 'pending', label: 'Pending', tone: 'blue', counts: isLive },
    { key: 'notGiven', label: 'Not given', tone: 'orange', counts: (ticket) => !ticket.assignedToId },
    scope === 'desk' ? withMe : waiting,
    { key: 'late', label: 'Late', tone: 'red', isAlert: true, counts: (ticket) => ticket.overdueHours > 0 },
  ];
}

const time = (ticket: Ticket) => new Date(ticket.createdAt).getTime();

/** What needs an answer first: my resolved tickets to confirm, then urgent, then the most late, then the oldest. */
export const byNeed = (tickets: Ticket[]) =>
  [...tickets].sort(
    (one, other) =>
      Number(other.status === 'RESOLVED') - Number(one.status === 'RESOLVED') ||
      Number(other.priority === 'URGENT') - Number(one.priority === 'URGENT') ||
      other.overdueHours - one.overdueHours ||
      time(one) - time(other),
  );

export interface TicketGroup {
  name: string;
  total: number;
  late: number;
}

/** Pending tickets counted by person or category, the most first. */
export function groupTickets(tickets: Ticket[], nameOf: (ticket: Ticket) => string): TicketGroup[] {
  const groups = new Map<string, TicketGroup>();
  tickets.forEach((ticket) => {
    const name = nameOf(ticket);
    const group = groups.get(name) ?? { name, total: 0, late: 0 };
    groups.set(name, {
      name,
      total: group.total + 1,
      late: group.late + Number(ticket.overdueHours > 0),
    });
  });
  return [...groups.values()].sort((one, other) => other.total - one.total);
}
