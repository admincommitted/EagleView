import type { DeskMe, TicketScope } from '@/types/helpdesk';

export interface TicketView {
  scope: TicketScope;
  label: string;
  emptyText: string;
  isFor: (me: DeskMe) => boolean;
}

/** The lists of the Tickets tab. The server checks the same rights again. */
export const TICKET_VIEWS: TicketView[] = [
  {
    scope: 'mine',
    label: 'My Tickets',
    emptyText: 'You have no ticket here. Press + to raise one.',
    isFor: () => true,
  },
  {
    scope: 'desk',
    label: 'Desk',
    emptyText: 'No ticket is waiting for the desk.',
    // the incharge's desk is every ticket, the same list as All Tickets
    isFor: (me) => me.onDesk && !me.incharge,
  },
  {
    scope: 'all',
    label: 'All Tickets',
    emptyText: 'No ticket found.',
    isFor: (me) => me.seesAll,
  },
];

/** Whoever works on tickets starts with that work, everyone else with their own tickets. */
export const firstScopeOf = (me: DeskMe): TicketScope => {
  if (me.incharge) return 'all';
  return me.onDesk ? 'desk' : 'mine';
};

/** Home shows the work to do; someone who only reads every ticket sees all of them there. */
export const homeScopeOf = (me: DeskMe): TicketScope => (me.seesAll && !me.onDesk ? 'all' : firstScopeOf(me));

/** My own list keeps a resolved ticket in sight until I say it is done; the others start with what is still to do. */
export const firstStatusOf = (scope: TicketScope) => (scope === 'mine' ? 'ACTIVE' : 'LIVE');
