import { useCallback, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { BranchFilter } from '@/components/common/BranchFilter';
import { DataList } from '@/components/common/DataList';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { FilterPanel, PeriodFields } from '@/components/common/FilterPanel';
import { RecordCard } from '@/components/common/RecordCard';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { ConsumableField } from '@/components/consumables/ConsumableField';
import { EntryBadge } from '@/components/consumables/EntryBadge';
import { Text } from '@/components/ui/text';
import { ANY } from '@/constants/assets';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { dayText } from '@/lib/assetText';
import { partyText, qtyText, signedQty, withUnit, entryToneOf } from '@/lib/consumableText';
import { consumableApi } from '@/services/consumableApi';
import type { LedgerQuery } from '@/types/consumable';

/** One item's ins and outs with the stock after each; ?itemId= and ?branch= choose it already. */
export default function ConsumableLedgerScreen() {
  const params = useLocalSearchParams<{ itemId?: string; branch?: string }>();
  const [itemId, setItemId] = useState(params.itemId ? Number(params.itemId) : null);
  const [branch, setBranch] = useState(params.branch ?? ANY);
  const [period, setPeriod] = useState({ from: '', to: '' });
  const { data: items, error: itemsError, refresh: reloadItems } = useLoadOnFocus(consumableApi.items);

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Item Ledger" showBack />
      <View className="border-b border-border pt-2">
        <FilterPanel>
          <ConsumableField
            items={items ?? []}
            value={itemId}
            error={itemsError || undefined}
            onChange={(item) => setItemId(item?.id ?? null)}
            isNeeded
          />
          <BranchFilter anyValue={ANY} value={branch} onChange={setBranch} />
          <PeriodFields {...period} onChange={(changes) => setPeriod((current) => ({ ...current, ...changes }))} />
        </FilterPanel>
      </View>
      {itemId ? (
        <LedgerList itemId={itemId} branch={branch} {...period} onRefresh={reloadItems} />
      ) : (
        <EmptyMessage icon="ledger" text="Choose the item to see its ledger" />
      )}
    </View>
  );
}

function LedgerList({ itemId, branch, from, to, onRefresh }: LedgerQuery & { onRefresh: () => Promise<void> }) {
  const {
    data: ledger,
    error,
    isRefreshing,
    refresh,
  } = useLoadOnFocus(useCallback(() => consumableApi.ledger({ itemId, branch, from, to }), [itemId, branch, from, to]));
  const unit = ledger?.item.unit ?? '';
  const refreshAll = async () => {
    await Promise.all([refresh(), onRefresh()]);
  };

  return (
    <DataList
      items={ledger && ledger.rows}
      keyOf={(line) => line.id}
      renderItem={(line) => (
        <RecordCard
          code={line.refNo ?? ''}
          date={dayText(line.entryDate)}
          title={`${signedQty(line.inQty - line.outQty)}  =  ${withUnit(line.balance, unit)}`}
          tone={entryToneOf(line.type)}
          badge={<EntryBadge type={line.type} />}
          facts={[
            { label: 'Branch', value: line.branch },
            { label: line.inQty > 0 ? 'From' : 'To', value: partyText(line) },
            { label: 'Remarks', value: line.remarks },
          ]}
        />
      )}
      error={error}
      isRefreshing={isRefreshing}
      onRefresh={refreshAll}
      noun="entry"
      nouns="entries"
      header={
        ledger && (
          <View className="flex-row gap-4">
            <Text className="text-[13px] font-semibold">Opening {qtyText(ledger.opening)}</Text>
            <Text className="text-[13px] font-semibold text-primary">Closing {withUnit(ledger.closing, unit)}</Text>
          </View>
        )
      }
      emptyIcon="ledger"
      emptyText="Nothing in these days"
    />
  );
}
