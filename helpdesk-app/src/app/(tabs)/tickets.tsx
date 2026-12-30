import { router, useLocalSearchParams } from 'expo-router';
import { TicketListPage } from '@/components/tickets/TicketListPage';
import { firstScopeOf, TICKET_VIEWS } from '@/constants/ticketViews';
import { useHelpdeskStore } from '@/store/helpdeskStore';

export default function TicketsScreen() {
  const me = useHelpdeskStore((state) => state.me);
  // the open list is in the address, so that Home can open the one it shows
  const { scope: chosen } = useLocalSearchParams<{ scope?: string }>();
  if (!me) return null;

  const views = TICKET_VIEWS.filter((view) => view.isFor(me));
  const viewOf = (scope?: string) => views.find((view) => view.scope === scope);
  // a right may be taken away while its list is open
  const view = viewOf(chosen) ?? viewOf(firstScopeOf(me)) ?? views[0];

  // each list has its own filters
  return (
    <TicketListPage key={view.scope} view={view} views={views} onChangeView={(scope) => router.setParams({ scope })} />
  );
}
