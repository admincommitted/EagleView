import { useState } from 'react';
import { router } from 'expo-router';
import { ShoppingCart, SlidersHorizontal } from 'lucide-react-native';
import { FlatList, RefreshControl, View } from 'react-native';
import { FloatingAddButton } from '@/components/common/AddButton';
import { BranchFilter } from '@/components/common/BranchFilter';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { FilterChips } from '@/components/common/FilterChips';
import { Notice } from '@/components/common/Notice';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';
import { PoCard } from '@/components/purchase/PoCard';
import { PoCardsSkeleton } from '@/components/purchase/PoSkeletons';
import { Text } from '@/components/ui/text';
import { ANY, PO_STATUS_FILTERS } from '@/constants/purchase';
import { usePurchaseOrders } from '@/hooks/usePurchaseOrders';
import { useHelpdeskStore } from '@/store/helpdeskStore';

const SPACE_FOR_ADD_BUTTON = 60;

/** The purchase orders. Who only decides them starts with the ones that wait for a decision. */
export default function PurchaseOrdersScreen() {
  const rights = useHelpdeskStore((state) => state.purchase.orders);
  const isApprover = rights.decide && !rights.add;
  const { orders, total, filters, change, error, isRefreshing, refresh, hasMore, loadMore } = usePurchaseOrders(
    isApprover ? 'Pending Approval' : ANY,
  );
  const [showFilters, setShowFilters] = useState(false);
  const bottomSpace = useTabBarSpace();
  const isFiltered = filters.search.trim() !== '' || filters.status !== ANY || filters.branch !== ANY;

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title="Purchase Orders"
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
          placeholder="PO number or vendor"
        />
      </ScreenHeader>
      <View className="border-b border-border">
        <FilterChips options={PO_STATUS_FILTERS} value={filters.status} onChange={(status) => change({ status })} />
        {showFilters && (
          <View className="px-3 pb-3">
            <BranchFilter anyValue={ANY} value={filters.branch} onChange={(branch) => change({ branch })} />
          </View>
        )}
      </View>
      <FlatList
        data={orders ?? []}
        keyExtractor={(order) => String(order.id)}
        renderItem={({ item }) => <PoCard order={item} />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          padding: 12,
          gap: 8,
          paddingBottom: bottomSpace + (rights.add ? SPACE_FOR_ADD_BUTTON : 0),
        }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
        onEndReached={loadMore}
        ListHeaderComponent={
          <>
            {error !== '' && <Notice tone="error">{error}</Notice>}
            {orders && orders.length > 0 && !error && (
              <Text className="text-xs text-muted-foreground">
                {total} purchase order{total === 1 ? '' : 's'}
              </Text>
            )}
          </>
        }
        ListFooterComponent={
          hasMore ? <Text className="py-2 text-center text-xs text-muted-foreground">Loading more ...</Text> : undefined
        }
        ListEmptyComponent={
          <>
            {!orders && !error && <PoCardsSkeleton />}
            {orders && (
              <EmptyMessage
                icon={ShoppingCart}
                text={isFiltered ? 'No purchase order matches' : 'No purchase order yet'}
              />
            )}
          </>
        }
      />
      {rights.add && (
        <FloatingAddButton label="New PO" showLabel bottom={bottomSpace} onPress={() => router.push('/po/form')} />
      )}
    </View>
  );
}
