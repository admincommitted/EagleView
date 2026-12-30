import { ToneBadge } from '@/components/common/ToneBadge';
import { ASSET_STATUSES, ASSET_TONE } from '@/constants/assets';
import { shownStatusOf } from '@/lib/assetText';
import type { Asset } from '@/types/asset';

export function AssetStatusBadge({ asset }: { asset: Pick<Asset, 'status' | 'repair'> }) {
  const status = shownStatusOf(asset);
  const label = ASSET_STATUSES.find((one) => one.value === status)?.label ?? status;
  return <ToneBadge tone={ASSET_TONE[status]} text={label} />;
}
