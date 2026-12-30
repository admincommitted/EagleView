import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { RefreshControl, ScrollView, View } from 'react-native';
import { ActionBar } from '@/components/common/ActionBar';
import { CardsSkeleton } from '@/components/common/CardsSkeleton';
import { FilterChips } from '@/components/common/FilterChips';
import { LoadError } from '@/components/common/LoadError';
import { Notice } from '@/components/common/Notice';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { AssetDetails } from '@/components/stock/AssetDetails';
import {
  AssetContracts,
  AssetFiles,
  AssetHistory,
  AssetRepairs,
  AssetServices,
  AssetTickets,
} from '@/components/stock/AssetRecords';
import { ASSET_ACTIONS, CARD_ACTIONS } from '@/constants/assetActions';
import { useAssetCard } from '@/hooks/useAssetCard';
import { useBottomInset } from '@/hooks/useBottomInset';
import { openAssetAction } from '@/lib/assetNavigation';
import { tagOf } from '@/lib/assetText';

const PARTS = [
  { value: 'details', label: 'Details' },
  { value: 'files', label: 'Files' },
  { value: 'services', label: 'Service' },
  { value: 'repairs', label: 'Repairs' },
  { value: 'contracts', label: 'Contracts' },
  { value: 'tickets', label: 'Tickets' },
  { value: 'history', label: 'History' },
];

/** The asset card: one asset with everything kept about it. */
export default function AssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const control = useAssetCard(Number(id));
  const [part, setPart] = useState('details');
  const bottomInset = useBottomInset();
  const { card, error, rights } = control;

  if (!card) {
    return (
      <View className="flex-1 bg-background">
        <ScreenHeader title="Asset" showBack />
        {error ? (
          <LoadError error={error} onRetry={control.refresh} />
        ) : (
          <View className="p-3">
            <CardsSkeleton label="Opening the asset" />
          </View>
        )}
      </View>
    );
  }

  const { asset } = card;
  const actions = CARD_ACTIONS.filter((kind) => rights.add && ASSET_ACTIONS[kind].isFor(asset));

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader
        title={tagOf(asset)}
        showBack
        right={
          rights.edit && (
            <HeaderButton
              icon={Pencil}
              label={`Edit ${tagOf(asset)}`}
              onPress={() => router.push({ pathname: '/stock/form', params: { id: asset.id } })}
            />
          )
        }
      />
      <View className="border-b border-border">
        <FilterChips options={PARTS} value={part} onChange={setPart} />
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomInset + 12 }}
        refreshControl={<RefreshControl refreshing={control.isRefreshing} onRefresh={control.refresh} />}
      >
        {error !== '' && <Notice tone="error">{error}</Notice>}
        {part === 'details' && <AssetDetails card={card} />}
        {part === 'files' && <AssetFiles card={card} control={control} />}
        {part === 'services' && <AssetServices card={card} control={control} />}
        {part === 'repairs' && <AssetRepairs card={card} />}
        {part === 'contracts' && <AssetContracts card={card} />}
        {part === 'tickets' && <AssetTickets card={card} />}
        {part === 'history' && <AssetHistory card={card} />}
      </ScrollView>
      <ActionBar
        actions={actions.map((kind) => {
          const { label, icon, isDanger } = ASSET_ACTIONS[kind];
          // an asset someone has already goes from one to the other
          const isTransfer = kind === 'assign' && asset.status === 'ASSIGNED';
          return {
            key: kind,
            label: isTransfer ? 'Transfer' : label,
            icon,
            isDanger,
            onPress: () => openAssetAction(kind, [asset.id]),
          };
        })}
      />
    </View>
  );
}
