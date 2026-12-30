import { useCallback, useState } from 'react';
import { SlidersHorizontal, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';
import { BranchFilter } from '@/components/common/BranchFilter';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DataList } from '@/components/common/DataList';
import { FilterChips } from '@/components/common/FilterChips';
import { FilterPanel, PeriodFields } from '@/components/common/FilterPanel';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { SlipCard } from '@/components/consumables/SlipCard';
import { ANY } from '@/constants/assets';
import { ENTRY_FILTERS } from '@/constants/consumables';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { useSend } from '@/hooks/useSend';
import { entryMatches, slipsOf } from '@/lib/consumableText';
import { monthStartIso } from '@/lib/dates';
import { consumableApi } from '@/services/consumableApi';
import { useHelpdeskStore } from '@/store/helpdeskStore';

/** Every slip, the newest first; it starts with this month. */
export default function ConsumableEntriesScreen() {
  const mayRemove = useHelpdeskStore((state) => state.purchase.consumables.remove);
  const [type, setType] = useState(ANY);
  const [branch, setBranch] = useState(ANY);
  const [period, setPeriod] = useState(() => ({ from: monthStartIso(), to: '' }));
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  /** the slip that may be deleted */
  const [removing, setRemoving] = useState<string | null>(null);
  const { busyWith, send } = useSend<'remove'>();
  const { data, error, isRefreshing, refresh } = useLoadOnFocus(
    useCallback(() => consumableApi.entries({ type, branch, ...period }), [type, branch, period]),
  );

  const confirmRemoval = async () => {
    if (!removing) return;
    await send('remove', async () => {
      await consumableApi.deleteSlip(removing);
      await refresh();
      return `${removing} deleted`;
    });
    setRemoving(null);
  };

  const slips = data && slipsOf(data).filter((slip) => slip.lines.some((entry) => entryMatches(entry, search)));

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title="Entries"
        showBack
        right={
          <HeaderButton
            icon={SlidersHorizontal}
            label={showFilters ? 'Hide the filters' : 'More filters'}
            onPress={() => setShowFilters((current) => !current)}
          />
        }
      >
        <SearchInput onHeader value={search} onChangeText={setSearch} placeholder="Item, slip, employee, vendor" />
      </ScreenHeader>
      <View className="border-b border-border">
        <FilterChips options={ENTRY_FILTERS} value={type} onChange={setType} />
        <FilterPanel>
          <PeriodFields {...period} onChange={(changes) => setPeriod((current) => ({ ...current, ...changes }))} />
          {showFilters && <BranchFilter anyValue={ANY} value={branch} onChange={setBranch} />}
        </FilterPanel>
      </View>
      <DataList
        items={slips}
        keyOf={(slip) => slip.key}
        renderItem={(slip) => (
          <SlipCard
            slip={slip}
            onRemove={mayRemove && slip.refNo !== null && !slip.isFromOrder ? () => setRemoving(slip.refNo) : undefined}
          />
        )}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="slip"
        emptyIcon="receipt"
        emptyText={data?.length ? 'No slip matches' : 'Nothing in these days'}
      />
      <ConfirmDialog
        isOpen={removing !== null}
        title={`Delete ${removing}?`}
        text="The whole slip goes, with all its items, and the stock changes back. This can not be undone."
        confirmLabel="Delete"
        confirmIcon={Trash2}
        isBusy={busyWith !== null}
        onConfirm={confirmRemoval}
        onCancel={() => setRemoving(null)}
      />
    </View>
  );
}
