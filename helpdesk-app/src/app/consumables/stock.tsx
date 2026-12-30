import { useCallback, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { BranchFilter } from '@/components/common/BranchFilter';
import { DataList } from '@/components/common/DataList';
import { FilterChips } from '@/components/common/FilterChips';
import { FilterPanel } from '@/components/common/FilterPanel';
import { RecordCard } from '@/components/common/RecordCard';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { ANY } from '@/constants/assets';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { openLedger } from '@/lib/consumableNavigation';
import { qtyText, stockMatches, totalValue, withUnit } from '@/lib/consumableText';
import { rupees } from '@/lib/purchaseText';
import { consumableApi } from '@/services/consumableApi';
import type { ConsumableStock } from '@/types/consumable';

const LOW = 'low';
const SHOW_FILTERS = [
  { value: ANY, label: 'All' },
  { value: LOW, label: 'Low stock' },
];

function StockRow({ row }: { row: ConsumableStock }) {
  return (
    <RecordCard
      code={row.branch || 'Not in stock yet'}
      title={row.name}
      tone={row.low ? 'red' : 'green'}
      badge={
        <Badge variant={row.low ? 'danger' : 'success'}>
          <Text>
            {withUnit(row.balance, row.unit)}
            {row.low && ' - Low'}
          </Text>
        </Badge>
      }
      facts={[
        { label: 'Minimum', value: row.minLevel > 0 ? withUnit(row.minLevel, row.unit) : null },
        { label: 'In / out', value: `${qtyText(row.inQty)} / ${qtyText(row.outQty)}` },
        { label: 'Value', value: `${rupees(row.value)} at ${rupees(row.rate)} each` },
      ]}
      onPress={() => openLedger(row.itemId, row.branch)}
    />
  );
}

/** What each branch has of each item; pressing one opens its ledger. */
export default function ConsumableStockScreen() {
  const { show: firstShow = ANY } = useLocalSearchParams<{ show?: string }>();
  const [show, setShow] = useState(firstShow);
  const [branch, setBranch] = useState(ANY);
  const [search, setSearch] = useState('');
  const { data, error, isRefreshing, refresh } = useLoadOnFocus(
    useCallback(() => consumableApi.stock(branch), [branch]),
  );
  const shown = data && data.filter((row) => (show === ANY || row.low) && stockMatches(row, search));

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Stock" showBack>
        <SearchInput onHeader value={search} onChangeText={setSearch} placeholder="Item, category or branch" />
      </ScreenHeader>
      <View className="border-b border-border">
        <FilterChips options={SHOW_FILTERS} value={show} onChange={setShow} />
        <FilterPanel>
          <BranchFilter anyValue={ANY} value={branch} onChange={setBranch} />
        </FilterPanel>
      </View>
      <DataList
        items={shown}
        keyOf={(row) => `${row.itemId}|${row.branch}`}
        renderItem={(row) => <StockRow row={row} />}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="line"
        header={
          shown &&
          shown.length > 0 && <Text className="text-[13px] font-semibold">Stock value {rupees(totalValue(shown))}</Text>
        }
        emptyIcon="box"
        emptyText={data?.length ? 'Nothing matches' : 'No item yet: add them under Items'}
      />
    </View>
  );
}
