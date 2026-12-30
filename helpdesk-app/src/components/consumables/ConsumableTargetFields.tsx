import { View } from 'react-native';
import { SelectField } from '@/components/common/SelectField';
import { TextField } from '@/components/common/TextField';
import { unitOptions } from '@/constants/consumables';
import type { useConsumableTarget } from '@/hooks/useConsumableTarget';
import type { ConsumableItem } from '@/types/consumable';
import { ConsumableField } from './ConsumableField';

interface ConsumableTargetFieldsProps {
  items: ConsumableItem[];
  control: ReturnType<typeof useConsumableTarget>;
}

/** An item that is there already, or the name and unit of a new one. */
export function ConsumableTargetFields({ items, control }: ConsumableTargetFieldsProps) {
  const { target, changeTarget, nameError } = control;
  return (
    <>
      <ConsumableField
        label="Consumable item"
        placeholder="New item, named below"
        items={items}
        value={target.itemId}
        onChange={(item) => changeTarget({ itemId: item?.id ?? null })}
      />
      {target.itemId === null && (
        <View className="flex-row gap-2">
          <View className="flex-1">
            <TextField
              label="New item name"
              autoCapitalize="characters"
              value={target.newItemName}
              error={nameError}
              onChangeText={(newItemName) => changeTarget({ newItemName })}
            />
          </View>
          <View className="w-28">
            <SelectField
              label="Unit"
              placeholder="Unit"
              options={unitOptions(target.unit)}
              value={target.unit}
              onChange={(unit) => changeTarget({ unit })}
            />
          </View>
        </View>
      )}
    </>
  );
}
