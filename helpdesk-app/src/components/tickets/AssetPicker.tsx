import { Laptop } from 'lucide-react-native';
import { PickerSheet } from '@/components/common/PickerSheet';
import { useAssetSearch } from '@/hooks/useAssetSearch';
import type { DeskAsset } from '@/types/helpdesk';

interface AssetPickerProps {
  onChoose: (asset: DeskAsset) => void;
  onClose: () => void;
}

/** Chooses the asset a ticket is about. */
export function AssetPicker({ onChoose, onClose }: AssetPickerProps) {
  const { search, setSearch, assets, error, isLoading } = useAssetSearch();
  return (
    <PickerSheet
      title="Choose an asset"
      icon={Laptop}
      searchPlaceholder="Tag, name, serial or person"
      search={search}
      onSearch={setSearch}
      items={assets}
      textOf={(asset) => ({ name: asset.name, detail: [asset.tag, asset.assignedTo].filter(Boolean).join(' - ') })}
      emptyText={search.trim() ? 'No asset matches' : 'No asset is in your name - search for one'}
      error={error}
      isLoading={isLoading}
      onChoose={onChoose}
      onClose={onClose}
    />
  );
}
