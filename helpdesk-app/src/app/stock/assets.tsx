import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { CheckCheck, ListChecks, PackageOpen, SlidersHorizontal, X } from 'lucide-react-native';
import { View } from 'react-native';
import { ActionBar } from '@/components/common/ActionBar';
import { FloatingAddButton, useAddButtonSpace } from '@/components/common/AddButton';
import { DataList } from '@/components/common/DataList';
import { FilterChips } from '@/components/common/FilterChips';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { AssetFilterPanel } from '@/components/stock/AssetFilterPanel';
import { StockCard } from '@/components/stock/StockCard';
import { ASSET_ACTIONS, TICKED_ACTIONS } from '@/constants/assetActions';
import { ANY, ASSET_STATUS_FILTERS } from '@/constants/assets';
import { useStockAssets } from '@/hooks/useStockAssets';
import { openAssetAction, openMoveToConsumables } from '@/lib/assetNavigation';
import { filterAssets, NO_ASSET_FILTERS, type AssetFilters } from '@/lib/assetText';
import { useHelpdeskStore } from '@/store/helpdeskStore';

/** The asset register. Several assets can be ticked to give, return, repair or move them together. */
export default function AssetsScreen() {
  const { status = ANY } = useLocalSearchParams<{ status?: string }>();
  const rights = useHelpdeskStore((state) => state.purchase.assets);
  const mayMove = useHelpdeskStore(({ purchase }) => purchase.consumables.see && purchase.consumables.add);
  const { data: assets, error, isRefreshing, refresh } = useStockAssets();
  const [filters, setFilters] = useState<AssetFilters>({ ...NO_ASSET_FILTERS, status });
  const [showFilters, setShowFilters] = useState(false);
  /** null = not ticking */
  const [ticked, setTicked] = useState<number[] | null>(null);
  const addButtonSpace = useAddButtonSpace();

  const change = (changes: Partial<AssetFilters>) => setFilters((current) => ({ ...current, ...changes }));
  const shown = assets && filterAssets(assets, filters);
  const shownIds = (shown ?? []).map((asset) => asset.id);
  // what is ticked but filtered away is not touched by the buttons
  const chosen = (ticked ?? []).filter((id) => shownIds.includes(id));
  const toggle = (id: number) =>
    setTicked((current) => (current?.includes(id) ? current.filter((one) => one !== id) : [...(current ?? []), id]));

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={ticked ? `${chosen.length} ticked` : 'Assets'}
        showBack
        right={
          <>
            {(rights.add || mayMove) && (
              <HeaderButton
                icon={ticked ? X : ListChecks}
                label={ticked ? 'Stop ticking' : 'Tick several assets'}
                onPress={() => setTicked(ticked ? null : [])}
              />
            )}
            <HeaderButton
              icon={SlidersHorizontal}
              label={showFilters ? 'Hide the filters' : 'More filters'}
              onPress={() => setShowFilters((current) => !current)}
            />
          </>
        }
      >
        <SearchInput
          onHeader
          value={filters.search}
          onChangeText={(search) => change({ search })}
          placeholder="Code, name, person, serial no., IP ..."
        />
      </ScreenHeader>
      <View className="border-b border-border">
        <FilterChips
          options={ASSET_STATUS_FILTERS}
          value={filters.status}
          onChange={(value) => change({ status: value })}
        />
        {showFilters && <AssetFilterPanel assets={assets ?? []} filters={filters} onChange={change} />}
      </View>
      <DataList
        items={shown}
        keyOf={(asset) => asset.id}
        renderItem={(asset) => (
          <StockCard
            asset={asset}
            tick={ticked ? { isChosen: ticked.includes(asset.id), onToggle: () => toggle(asset.id) } : undefined}
          />
        )}
        error={error}
        isRefreshing={isRefreshing}
        onRefresh={refresh}
        noun="asset"
        emptyIcon="assets"
        emptyText={assets?.length ? 'No asset matches' : 'No asset yet'}
        bottomSpace={rights.add && !ticked ? addButtonSpace : undefined}
      />
      {ticked && (
        <ActionBar
          actions={[
            ...(rights.add ? TICKED_ACTIONS : []).map((kind) => ({
              key: kind,
              label: ASSET_ACTIONS[kind].label,
              icon: ASSET_ACTIONS[kind].icon,
              disabled: chosen.length === 0,
              onPress: () => openAssetAction(kind, chosen),
            })),
            ...(mayMove
              ? [
                  {
                    key: 'consumables',
                    label: 'To consumables',
                    icon: PackageOpen,
                    disabled: chosen.length === 0,
                    onPress: () => openMoveToConsumables(chosen),
                  },
                ]
              : []),
            { key: 'all', label: `Tick all ${shownIds.length}`, icon: CheckCheck, onPress: () => setTicked(shownIds) },
          ]}
        />
      )}
      {rights.add && !ticked && <FloatingAddButton label="New asset" onPress={() => router.push('/stock/form')} />}
    </View>
  );
}
