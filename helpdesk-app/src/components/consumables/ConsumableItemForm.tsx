import { useState } from 'react';
import { Save, Trash2 } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FieldPair } from '@/components/common/FilterPanel';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { SelectField } from '@/components/common/SelectField';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { unitOptions } from '@/constants/consumables';
import { useConsumableItemForm } from '@/hooks/useConsumableItemForm';
import { amountText } from '@/lib/assetText';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { ConsumableItem } from '@/types/consumable';

export function ConsumableItemForm({ item }: { item?: ConsumableItem }) {
  const rights = useHelpdeskStore((state) => state.purchase.consumables);
  const { draft, change, nameError, busyWith, save, remove } = useConsumableItemForm(item);
  const [isAsking, setIsAsking] = useState(false);
  const maySave = item ? rights.edit : rights.add;

  const confirmRemoval = async () => {
    await remove();
    setIsAsking(false);
  };

  return (
    <FormPage>
      <ScreenHeader
        title={item ? 'Edit Item' : 'New Item'}
        showBack
        right={
          item && rights.remove && <HeaderButton icon={Trash2} label="Delete item" onPress={() => setIsAsking(true)} />
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <TextField
          label="Item name"
          placeholder="A4 PAPER, HP 88A TONER ..."
          autoCapitalize="characters"
          value={draft.name}
          error={nameError}
          onChangeText={(name) => change({ name })}
        />
        <FieldPair>
          <SelectField
            label="Unit"
            placeholder="Choose the unit"
            options={unitOptions(draft.unit)}
            value={draft.unit}
            onChange={(unit) => change({ unit })}
          />
          <TextField
            label="Minimum level"
            placeholder="0 = no alert"
            keyboardType="decimal-pad"
            value={draft.minLevel}
            onChangeText={(minLevel) => change({ minLevel: amountText(minLevel) })}
          />
        </FieldPair>
        <TextField
          label="Category (optional)"
          placeholder="Stationery, Printer, Pantry ..."
          value={draft.category}
          onChangeText={(category) => change({ category })}
        />
        <SwitchRow
          label="Active"
          hint="Can be chosen on a new slip"
          checked={draft.isActive}
          onChange={(isActive) => change({ isActive })}
        />
      </ScrollView>
      {maySave && (
        <FormFooter>
          <Button icon={Save} isLoading={busyWith === 'save'} disabled={busyWith !== null} onPress={save}>
            <Text>Save</Text>
          </Button>
        </FormFooter>
      )}
      {item && (
        <ConfirmDialog
          isOpen={isAsking}
          title={`Delete ${item.name}?`}
          text="This works only for an item that was never in stock. Otherwise switch Active off."
          confirmLabel="Delete"
          confirmIcon={Trash2}
          isBusy={busyWith === 'remove'}
          onConfirm={confirmRemoval}
          onCancel={() => setIsAsking(false)}
        />
      )}
    </FormPage>
  );
}
