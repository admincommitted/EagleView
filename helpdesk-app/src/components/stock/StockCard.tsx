import { Pressable, View } from 'react-native';
import { CheckBox } from '@/components/common/CheckRow';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { ASSET_TONE } from '@/constants/assets';
import { openAsset } from '@/lib/assetNavigation';
import { holderText, keyDetailText, shownStatusOf, tagOf } from '@/lib/assetText';
import type { Asset } from '@/types/asset';
import { AssetStatusBadge } from './AssetStatusBadge';

interface StockCardProps {
  asset: Asset;
  /** while several are being ticked: whether this one is, and what a press does */
  tick?: { isChosen: boolean; onToggle: () => void };
}

/** An asset in short; pressing it opens the whole of it. */
export function StockCard({ asset, tick }: StockCardProps) {
  const machine = [[asset.brand, asset.model].filter(Boolean).join(' '), keyDetailText(asset)];
  const place = [holderText(asset) || asset.location, asset.branch];
  const tag = tagOf(asset);
  return (
    <Pressable
      role={tick ? 'checkbox' : 'button'}
      aria-checked={tick?.isChosen}
      accessibilityLabel={tick ? `Tick ${tag}` : `Open ${tag}`}
      onPress={tick ? tick.onToggle : () => openAsset(asset.id)}
      className="active:opacity-70"
    >
      <Card tone={ASSET_TONE[shownStatusOf(asset)]} className="flex-row items-center gap-3 px-3 py-2.5">
        {tick && <CheckBox isChosen={tick.isChosen} />}
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Text className="text-xs font-semibold text-primary">{tag}</Text>
            <Text numberOfLines={1} className="flex-1 text-xs text-muted-foreground">
              {asset.category}
            </Text>
            <AssetStatusBadge asset={asset} />
          </View>
          <Text numberOfLines={1} className="text-sm font-semibold">
            {asset.assetName}
            {(asset.quantity ?? 1) > 1 && ` x ${asset.quantity}`}
          </Text>
          {[machine, place].map((parts, line) => {
            const text = parts.filter(Boolean).join('  |  ');
            return (
              text !== '' && (
                <Text key={line} numberOfLines={1} className="text-xs text-muted-foreground">
                  {text}
                </Text>
              )
            );
          })}
        </View>
      </Card>
    </Pressable>
  );
}
