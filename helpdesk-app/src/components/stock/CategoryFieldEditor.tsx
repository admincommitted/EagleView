import { ArrowDown, ArrowUp, Check, ChevronDown, Trash2, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { SelectField } from '@/components/common/SelectField';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { FIELD_TYPE_OPTIONS, type CategoryFieldType } from '@/constants/assets';
import type { AssetCategoryControl, CategoryFieldDraft } from '@/hooks/useAssetCategoryForm';

interface CategoryFieldEditorProps {
  field: CategoryFieldDraft;
  isFirst: boolean;
  isLast: boolean;
  control: AssetCategoryControl;
}

/** A box of the category: one line, or its settings while it is open. */
export function CategoryFieldEditor({ field, isFirst, isLast, control }: CategoryFieldEditorProps) {
  const { openRow, setOpenRow, changeField, removeField, moveField, errors } = control;
  const { rowId, label, type } = field;
  const typeLabel = FIELD_TYPE_OPTIONS.find((option) => option.value === type)?.label;

  if (openRow !== rowId) {
    return (
      <Pressable
        role="button"
        accessibilityLabel={`Edit ${label}`}
        onPress={() => setOpenRow(rowId)}
        className="flex-row items-center gap-2 rounded-lg border border-border px-3 py-2 active:bg-accent"
      >
        <View className="flex-1">
          <Text numberOfLines={1} className="text-sm font-medium">
            {label || 'No name yet'}
          </Text>
          <Text numberOfLines={1} className="text-xs text-muted-foreground">
            {[typeLabel, field.required && 'must be filled', type === 'date' && field.alert && 'in Renewals']
              .filter(Boolean)
              .join('  |  ')}
          </Text>
        </View>
        <Icon as={ChevronDown} size={16} className="text-muted-foreground" />
      </Pressable>
    );
  }

  const error = errors.boxes[rowId];
  return (
    <View className="gap-2.5 rounded-lg border border-border bg-secondary/40 p-2.5">
      <TextField
        label="Name of the box"
        placeholder="RAM, insurance till ..."
        value={label}
        error={label.trim() ? undefined : error}
        onChangeText={(text) => changeField(rowId, { label: text })}
      />
      <SelectField
        label="Kind"
        placeholder="Choose the kind"
        options={FIELD_TYPE_OPTIONS}
        value={type}
        onChange={(chosen) => changeField(rowId, { type: chosen as CategoryFieldType })}
      />
      {type === 'select' && (
        <TextField
          label="Choices"
          placeholder="Petrol, Diesel, CNG"
          value={field.optionsText}
          error={label.trim() ? error : undefined}
          onChangeText={(optionsText) => changeField(rowId, { optionsText })}
        />
      )}
      <SwitchRow
        label="Must be filled"
        checked={Boolean(field.required)}
        onChange={(required) => changeField(rowId, { required })}
      />
      {type === 'date' && (
        <SwitchRow
          label="Show in Renewals"
          hint="For dates such as insurance or PUC; the expiry mail has it too"
          checked={Boolean(field.alert)}
          onChange={(alert) => changeField(rowId, { alert })}
        />
      )}
      <View className="flex-row items-center">
        <RowButton icon={ArrowUp} label="Move up" disabled={isFirst} onPress={() => moveField(rowId, -1)} />
        <RowButton icon={ArrowDown} label="Move down" disabled={isLast} onPress={() => moveField(rowId, 1)} />
        <RowButton icon={Trash2} label="Remove the box" isDanger onPress={() => removeField(rowId)} />
        <Button icon={Check} size="sm" className="ml-auto" onPress={() => setOpenRow(null)}>
          <Text>Done</Text>
        </Button>
      </View>
    </View>
  );
}

interface RowButtonProps {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  isDanger?: boolean;
  onPress: () => void;
}

function RowButton({ icon, label, disabled, isDanger, onPress }: RowButtonProps) {
  return (
    <Button variant="ghost" size="icon" accessibilityLabel={label} disabled={disabled} onPress={onPress}>
      <Icon as={icon} size={18} className={isDanger ? 'text-destructive' : 'text-primary'} />
    </Button>
  );
}
