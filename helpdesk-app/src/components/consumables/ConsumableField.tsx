import { Package } from 'lucide-react-native';
import { SearchPickerField } from '@/components/common/SearchPickerField';
import type { ConsumableItem } from '@/types/consumable';

interface ConsumableFieldProps {
  label?: string;
  placeholder?: string;
  items: ConsumableItem[];
  value: number | null;
  error?: string;
  onChange: (item: ConsumableItem | null) => void;
  isNeeded?: boolean;
}

const textOf = (item: ConsumableItem) => ({
  name: `${item.name} (${item.unit})`,
  detail: item.category ?? '',
});

export function ConsumableField({ label = 'Item', placeholder = 'Choose the item', ...field }: ConsumableFieldProps) {
  return (
    <SearchPickerField
      {...field}
      label={label}
      icon={Package}
      placeholder={placeholder}
      searchPlaceholder="Name or category"
      emptyText="No such item"
      textOf={textOf}
    />
  );
}
