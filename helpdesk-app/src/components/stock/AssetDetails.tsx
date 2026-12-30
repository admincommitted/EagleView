import { View } from 'react-native';
import { FileTile } from '@/components/common/FileTile';
import { Facts } from '@/components/common/Facts';
import { TitledCard } from '@/components/common/TitledCard';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { OWNERSHIP_OPTIONS, ASSET_TONE } from '@/constants/assets';
import { boxText, dayText, holderText, tagOf, shownStatusOf } from '@/lib/assetText';
import { rupees } from '@/lib/purchaseText';
import type { AssetCardData } from '@/types/asset';
import { AssetStatusBadge } from './AssetStatusBadge';

const amountOf = (amount: number | string | null) => (Number(amount) ? rupees(amount) : null);

/** Who has the asset, what it is, and how it was bought. */
export function AssetDetails({ card }: { card: AssetCardData }) {
  const { asset, category } = card;
  const isRented = asset.ownership !== null && asset.ownership !== 'OWN';
  const boxes = (category?.fields ?? []).map((field) => {
    const value = field.key ? asset.details[field.key] : '';
    return { label: field.label, value: value ? boxText(field, value) : null };
  });

  return (
    <>
      <Card tone={ASSET_TONE[shownStatusOf(asset)]} className="gap-2.5 px-3">
        <View className="gap-1">
          <View className="flex-row items-center gap-2">
            <Text numberOfLines={1} className="flex-1 text-xs text-muted-foreground">
              {[tagOf(asset), category?.name ?? asset.category].filter(Boolean).join('  |  ')}
            </Text>
            {isRented && (
              <Badge variant="warning">
                <Text>{OWNERSHIP_OPTIONS.find((one) => one.value === asset.ownership)?.label}</Text>
              </Badge>
            )}
            <AssetStatusBadge asset={asset} />
          </View>
          <Text className="text-base font-semibold">{asset.assetName}</Text>
        </View>
        <Facts
          facts={[
            { label: 'With', value: holderText(asset) },
            { label: 'Since', value: asset.status === 'ASSIGNED' ? dayText(asset.assignedDate) : null },
            { label: 'Repair vendor', value: asset.repair?.vendorName ?? null },
            { label: 'Brand', value: asset.brand },
            { label: 'Model', value: asset.model },
            { label: 'Serial No.', value: asset.serialNo },
            { label: 'Branch', value: asset.branch },
            { label: 'Location', value: asset.location },
            { label: 'Quantity', value: (asset.quantity ?? 1) > 1 ? String(asset.quantity) : null },
            { label: 'Remarks', value: asset.description },
            { label: 'Discarded for', value: asset.discardReason },
          ]}
        />
        {asset.discardPhotoUrl && (
          <View className="flex-row">
            <FileTile file={{ id: asset.id, name: 'Discard photo', url: asset.discardPhotoUrl }} />
          </View>
        )}
      </Card>
      {category && boxes.some((box) => box.value) && (
        <TitledCard title={`${category.name} details`}>
          <Facts facts={boxes} />
        </TitledCard>
      )}
      <TitledCard title={isRented ? 'Purchase and rent' : 'Purchase'}>
        <Facts
          facts={[
            { label: 'Inward', value: dayText(asset.inwardDate) },
            { label: 'Value', value: amountOf(asset.purchaseValue) },
            { label: 'Vendor', value: asset.vendorName },
            { label: 'Bill No.', value: asset.billNo },
            { label: 'Warranty till', value: dayText(asset.warrantyExpiryDate) },
            { label: 'Rented from', value: asset.rentVendor },
            { label: 'Rent a month', value: amountOf(asset.rentAmount) },
            { label: 'Agreement till', value: dayText(asset.rentTill) },
          ]}
        />
        {asset.billUrl && (
          <View className="flex-row">
            <FileTile file={{ id: asset.id, name: 'Bill / Warranty', url: asset.billUrl }} />
          </View>
        )}
      </TitledCard>
    </>
  );
}
