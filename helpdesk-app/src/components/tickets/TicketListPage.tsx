import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react-native';
import { FlatList, RefreshControl, View } from 'react-native';
import { BranchFilter } from '@/components/common/BranchFilter';
import { ChoiceField } from '@/components/common/ChoiceField';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { FilterChips } from '@/components/common/FilterChips';
import { Notice } from '@/components/common/Notice';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';
import { CATEGORY_TYPES } from '@/constants/categories';
import type { TicketView } from '@/constants/ticketViews';
import { STATUS_FILTERS } from '@/constants/tickets';
import { useTickets } from '@/hooks/useTickets';
import type { TicketScope } from '@/types/helpdesk';
import { TicketRow } from './TicketRow';
import { TicketListSkeleton } from './TicketSkeletons';

const ANY = 'ALL';
const TYPE_CHOICES = [{ value: ANY, label: 'All' }, ...CATEGORY_TYPES];

interface TicketListPageProps {
  view: TicketView;
  /** the lists this user may switch between */
  views: TicketView[];
  onChangeView: (scope: TicketScope) => void;
}

/** The Tickets tab: my own tickets and, for those who may see them, the desk's or all. */
export function TicketListPage({ view, views, onChangeView }: TicketListPageProps) {
  const { scope, emptyText } = view;
  const { tickets, filters, change, error, isRefreshing, refresh } = useTickets(scope);
  const [showFilters, setShowFilters] = useState(false);
  const bottomSpace = useTabBarSpace();

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={views.length > 1 ? 'Tickets' : view.label}
        right={
          <HeaderButton
            icon={SlidersHorizontal}
            label={showFilters ? 'Hide the filters' : 'More filters'}
            onPress={() => setShowFilters((shown) => !shown)}
          />
        }
      >
        <SearchInput
          onHeader
          value={filters.search}
          onChangeText={(search) => change({ search })}
          placeholder="Ticket no., problem, person or asset"
        />
      </ScreenHeader>
      <View className="border-b border-border">
        {views.length > 1 && (
          <View className="px-3 pt-2.5">
            <ChoiceField
              options={views.map((one) => ({ value: one.scope, label: one.label }))}
              value={scope}
              onChange={onChangeView}
            />
          </View>
        )}
        <FilterChips options={STATUS_FILTERS} value={filters.status} onChange={(status) => change({ status })} />
        {showFilters && (
          <View className="gap-2.5 px-3 pb-3">
            <ChoiceField
              label="For"
              options={TYPE_CHOICES}
              value={filters.type}
              onChange={(type) => change({ type })}
            />
            {scope !== 'mine' && (
              <BranchFilter anyValue={ANY} value={filters.branch} onChange={(branch) => change({ branch })} />
            )}
          </View>
        )}
      </View>
      <FlatList
        data={tickets ?? []}
        keyExtractor={(ticket) => String(ticket.id)}
        renderItem={({ item }) => <TicketRow ticket={item} scope={scope} />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: bottomSpace }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
        ListHeaderComponent={error ? <Notice tone="error">{error}</Notice> : undefined}
        ListEmptyComponent={
          <>
            {!tickets && !error && <TicketListSkeleton />}
            {tickets && <EmptyMessage icon="helpDesk" text={filters.search.trim() ? 'No ticket matches' : emptyText} />}
          </>
        }
      />
    </View>
  );
}
