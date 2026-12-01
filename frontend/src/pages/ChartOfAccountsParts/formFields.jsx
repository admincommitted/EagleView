import { cn } from '@/lib/utils';
import { Checkbox, Field, Input, NumberInput, SelectBox, Textarea } from '@/components/ui';

// form boxes of the chart of accounts screens: one cell of a FieldGrid each, the label on the box border
export function TextField({ label, required, value, onChange, placeholder, upper, type = 'text', multiline, span }) {
  return (
    <Field label={label} required={required} span={span}>
      {multiline
        ? <Textarea rows={3} data-allow-text="" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
        : <Input type={type} data-allow-text="" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={cn(upper && 'tw:uppercase')} />}
    </Field>
  );
}

export function NumberField({ label, value, onChange, decimals, leftIcon }) {
  return (
    <Field label={label}>
      <NumberInput value={value} onValueChange={onChange} decimals={decimals} leftIcon={leftIcon} />
    </Field>
  );
}

export function SelectField({ label, required, value, onChange, options, emptyLabel, disabled }) {
  return (
    <Field label={label} required={required}>
      <SelectBox
        options={options}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        placeholder={emptyLabel}
        clearable={Boolean(emptyLabel)}
        clearLabel={emptyLabel}
        className="tw:w-full"
      />
    </Field>
  );
}

// a tick box as one cell: a box of the same height as the others with the label inside it
export function CheckField({ label, checked, onChange }) {
  return (
    <Field label={label}>
      <Checkbox checked={Boolean(checked)} onCheckedChange={(state) => onChange(state === true)} />
    </Field>
  );
}
