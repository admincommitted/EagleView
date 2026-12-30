import { DateField } from '@/components/common/DateField';
import { SelectField } from '@/components/common/SelectField';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { amountText } from '@/lib/assetText';
import type { CategoryField } from '@/types/asset';

const NONE = 'none';

interface CategoryBoxProps {
  field: CategoryField;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}

/** A box that only this kind of asset has, drawn by its type. */
export function CategoryBox({ field, value, error, onChange }: CategoryBoxProps) {
  const label = field.required ? field.label : `${field.label} (optional)`;
  switch (field.type) {
    case 'date':
      return <DateField label={label} value={value} error={error} onChange={onChange} />;
    case 'select':
      return (
        <SelectField
          label={label}
          placeholder="Choose"
          options={[
            ...(field.required ? [] : [{ value: NONE, label: '(none)' }]),
            ...(field.options ?? []).map((option) => ({ value: option, label: option })),
          ]}
          value={value || null}
          error={error}
          onChange={(chosen) => onChange(chosen === NONE ? '' : chosen)}
        />
      );
    case 'yesno':
      return (
        <SwitchRow label={field.label} checked={value === 'Yes'} onChange={(isYes) => onChange(isYes ? 'Yes' : 'No')} />
      );
    default:
      return (
        <TextField
          label={label}
          keyboardType={field.type === 'number' ? 'decimal-pad' : 'default'}
          autoCapitalize="characters"
          value={value}
          error={error}
          onChangeText={(text) => onChange(field.type === 'number' ? amountText(text) : text)}
        />
      );
  }
}
