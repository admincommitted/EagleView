import { Check, Plus, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { SelectField } from '@/components/common/SelectField';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { usePastItems } from '@/hooks/usePastItems';
import type { PoFormControl } from '@/hooks/usePoForm';
import { amountsOf, rupees } from '@/lib/purchaseText';
import { dayOf } from '@/lib/ticketText';
import type { PastItem, PoItemDraft } from '@/types/purchase';

const NUMBER_FIELDS = [
  { field: 'quantity', label: 'Quantity' },
  { field: 'unitPrice', label: 'Unit price' },
  { field: 'gstRate', label: 'GST %' },
] as const;

const onlyNumber = (text: string) => text.replace(/[^\d.]/g, '');

interface PoItemEditorProps {
  draft: PoItemDraft;
  isNew: boolean;
  /** an empty list has nothing to go back to */
  canCancel: boolean;
  control: PoFormControl;
}

/** The fields of one item. While its name is typed, items bought before are offered with their last price. */
export function PoItemEditor({ draft, isNew, canCancel, control }: PoItemEditorProps) {
  const { departments, itemErrors, changeItem, saveItem, closeItem } = control;
  const { pastItems, search, forget } = usePastItems();

  const typeName = (itemName: string) => {
    changeItem({ itemName });
    search(itemName);
  };
  const takePastItem = (item: PastItem) => {
    changeItem({
      itemName: item.itemName,
      unitPrice: String(Number(item.unitPrice) || 0),
      gstRate: String(Number(item.gstRate) || 0),
    });
    forget();
  };

  const options = departments.map(({ id, name }) => ({ value: String(id), label: name }));
  // a department that was switched off later stays on an old PO
  if (draft.departmentId && !options.some(({ value }) => value === draft.departmentId)) {
    options.push({ value: draft.departmentId, label: draft.department });
  }

  return (
    <View className="gap-2.5 rounded-lg border border-border bg-secondary/40 p-2.5">
      <TextField
        label="Item name"
        placeholder="Laptop, toner, chair ..."
        autoCapitalize="characters"
        value={draft.itemName}
        error={itemErrors.itemName}
        onChangeText={typeName}
      />
      {pastItems.length > 0 && (
        <View className="overflow-hidden rounded-lg border border-border bg-card">
          {pastItems.map((item) => (
            <Pressable
              key={item.itemName}
              role="button"
              accessibilityLabel={`Use ${item.itemName}`}
              onPress={() => takePastItem(item)}
              className="border-b border-border px-3 py-1.5 active:bg-accent"
            >
              <Text numberOfLines={1} className="text-[13px] font-medium">
                {item.itemName}
              </Text>
              <Text numberOfLines={1} className="text-xs text-muted-foreground">
                Last {rupees(item.unitPrice)} + {Number(item.gstRate) || 0}% on {dayOf(item.lastPurchased)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <SelectField
        label={departments.length > 0 ? 'Department' : 'Department (optional)'}
        placeholder="Choose the department"
        options={options}
        value={draft.departmentId || null}
        error={itemErrors.departmentId}
        onChange={(departmentId) =>
          changeItem({ departmentId, department: options.find(({ value }) => value === departmentId)?.label ?? '' })
        }
      />
      <TextField
        label="Employee (optional)"
        placeholder="Who will use it"
        autoCapitalize="characters"
        value={draft.employeeName}
        onChangeText={(employeeName) => changeItem({ employeeName })}
      />
      <View className="flex-row gap-2">
        {NUMBER_FIELDS.map(({ field, label }) => (
          <View key={field} className="flex-1">
            <TextField
              label={label}
              keyboardType="decimal-pad"
              selectTextOnFocus
              value={draft[field]}
              error={itemErrors[field]}
              onChangeText={(text) => changeItem({ [field]: onlyNumber(text) })}
            />
          </View>
        ))}
      </View>
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 text-[13px] font-semibold">Total {rupees(amountsOf(draft).total)}</Text>
        {canCancel && (
          <Button icon={X} variant="outline" size="sm" onPress={closeItem}>
            <Text>Cancel</Text>
          </Button>
        )}
        <Button icon={isNew ? Plus : Check} size="sm" onPress={saveItem}>
          <Text>{isNew ? 'Add item' : 'Update item'}</Text>
        </Button>
      </View>
    </View>
  );
}
