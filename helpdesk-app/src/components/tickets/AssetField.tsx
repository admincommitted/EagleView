import { useState } from 'react';
import { PickerField } from '@/components/common/PickerField';
import type { DeskAsset } from '@/types/helpdesk';
import { AssetPicker } from './AssetPicker';

interface AssetFieldProps {
  asset: DeskAsset | null;
  onChange: (asset: DeskAsset | null) => void;
}

export function AssetField({ asset, onChange }: AssetFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const choose = (chosen: DeskAsset) => {
    onChange(chosen);
    setIsOpen(false);
  };

  return (
    <>
      <PickerField
        label="Asset (optional)"
        text={asset ? `${asset.tag} - ${asset.name}` : ''}
        placeholder="No asset"
        onOpen={() => setIsOpen(true)}
        onClear={() => onChange(null)}
      />
      {isOpen && <AssetPicker onChoose={choose} onClose={() => setIsOpen(false)} />}
    </>
  );
}
