import { cn } from '@/lib/utils';
import { Checkbox, Field, fieldGridClass, Input, Label } from '@/components/ui';

// the field grid of the party form (styles/tailwind.css .field-grid): labels beside the boxes, lined up down the form
export const PARTY_GRID_5 = fieldGridClass();

export const PARTY_FLEX_ROW = fieldGridClass();

// the compact bordered box that holds the form fields of a tab
export function FormBox({ className, children }) {
  return <div className={cn('tw:flex tw:flex-col tw:gap-2.5 tw:rounded-lg tw:border tw:border-border tw:bg-page tw:p-2.5', className)}>{children}</div>;
}

// an auto-width inline tick box aligned level with the 26px floating boxes beside it
export function CheckField({ label, checked, onCheckedChange, title, className, labelClassName }) {
  return (
    <div className={cn('tw:flex tw:w-auto tw:shrink-0 tw:items-center tw:pt-2', className)}>
      <Label
        title={title}
        className={cn('tw:h-[26px] tw:w-auto tw:cursor-pointer tw:gap-1.5 tw:px-0.5 tw:normal-case', labelClassName)}
      >
        <Checkbox checked={Boolean(checked)} onCheckedChange={(value) => onCheckedChange(value === true)} />
        {label}
      </Label>
    </div>
  );
}

// a text box bound to one key of a record
export function RecordTextField({ label, field, record, onChange, required, className, inputClassName, span, ...input }) {
  return (
    <Field label={label} required={required} span={span} className={className}>
      <Input data-allow-text="" required={required} className={inputClassName} value={record[field] || ''}
        onChange={(event) => onChange(field, event.target.value)} {...input} />
    </Field>
  );
}

// a button that sits inline in a row of fields, aligned with the 26px boxes
export function ButtonCell({ className, children }) {
  return (
    <div className={cn('tw:flex tw:w-auto tw:shrink-0 tw:items-center tw:pt-2', className)}>
      <div className="tw:flex tw:h-[26px] tw:items-center tw:gap-1.5">{children}</div>
    </div>
  );
}
