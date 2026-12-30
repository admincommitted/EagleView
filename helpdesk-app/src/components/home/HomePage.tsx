import { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { RefreshControl, ScrollView, View } from 'react-native';
import { CountTiles } from '@/components/common/CountTiles';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { Notice } from '@/components/common/Notice';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';
import { TicketRow } from '@/components/tickets/TicketRow';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { firstStatusOf } from '@/constants/ticketViews';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { byNeed, groupTickets, ticketCountsFor } from '@/lib/homeTickets';
import { helpdeskApi } from '@/services/helpdeskApi';
import { useNotificationStore } from '@/store/notificationStore';
import type { DeskMe, TicketScope } from '@/types/helpdesk';
import { GroupCard } from './GroupCard';
import { HomeSkeleton } from './HomeSkeleton';

const ROWS_SHOWN = 5;

/** What is going on: the numbers, the tickets to answer first and, for those who see all, how the work is spread. */
export function HomePage({ me, scope }: { me: DeskMe; scope: TicketScope }) {
  const fetchTickets = useCallback(
    () => helpdeskApi.tickets({ scope, status: firstStatusOf(scope), type: 'ALL', branch: 'ALL', search: '' }),
    [scope],
  );
  const { data: tickets, error, isRefreshing, refresh } = useLoadOnFocus(fetchTickets);
  const counts = ticketCountsFor(me, scope);
  const [chosen, setChosen] = useState(counts[0].key);
  const bottomSpace = useTabBarSpace();
  const loadUnread = useNotificationStore((state) => state.loadCount);

  const count = counts.find((one) => one.key === chosen) ?? counts[0];
  const shown = byNeed((tickets ?? []).filter(count.counts));
  const refreshAll = () => {
    void loadUnread();
    void refresh();
  };
  const seeAll = () => router.navigate({ pathname: '/tickets', params: { scope } });

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={`Hello, ${me.name}`} right={<NotificationBell />} />
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomSpace }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refreshAll} />}
      >
        {error !== '' && <Notice tone="error">{error}</Notice>}
        {!tickets && !error && <HomeSkeleton tiles={counts.length} />}
        {tickets && (
          <>
            <CountTiles
              tiles={counts.map((one) => ({ ...one, total: tickets.filter(one.counts).length }))}
              chosen={count.key}
              onChoose={setChosen}
            />
            <View className="gap-1.5">
              <View className="h-8 flex-row items-center justify-between">
                <Text className="text-sm font-semibold">
                  {shown.length > ROWS_SHOWN ? `${count.label} - top ${ROWS_SHOWN}` : count.label}
                </Text>
                <Button variant="ghost" size="sm" onPress={seeAll}>
                  <Icon as={ArrowRight} size={16} className="text-primary" />
                  <Text className="text-primary">See all</Text>
                </Button>
              </View>
              {shown.length > 0 ? (
                <View className="gap-2">
                  {shown.slice(0, ROWS_SHOWN).map((ticket) => (
                    <TicketRow key={ticket.id} ticket={ticket} scope={scope} />
                  ))}
                </View>
              ) : (
                <Card className="py-0">
                  <EmptyMessage
                    icon="helpDesk"
                    text={scope === 'mine' ? 'No ticket here. Press + to raise one.' : 'Nothing here right now.'}
                  />
                </Card>
              )}
            </View>
            {scope === 'all' && tickets.length > 0 && (
              <>
                <GroupCard
                  title="Pending with"
                  groups={groupTickets(tickets, (ticket) => ticket.assignedToName || 'Given to nobody yet')}
                />
                <GroupCard
                  title="Pending by category"
                  groups={groupTickets(tickets, (ticket) =>
                    [ticket.type, ticket.categoryName].filter(Boolean).join(' / '),
                  )}
                />
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
