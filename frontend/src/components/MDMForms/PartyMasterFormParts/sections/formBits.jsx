import { cn } from '@/lib/utils';
import { Checkbox, Field, Input } from '@/components/ui';

// the bordered box that holds the form fields of a tab, as on every master page
export function FormBox({ className, children }) {
  return <div className={cn('tw:flex tw:flex-col tw:gap-4 tw:rounded-lg tw:border tw:border-border tw:bg-page tw:p-4', className)}>{children}</div>;
}

// a tick box drawn as one grid cell with its label inside
export function CheckField({ label, checked, onCheckedChange, title, labelClassName }) {
  return (
    <Field label={label} labelClassName={labelClassName}>
      <Checkbox title={title} checked={Boolean(checked)} onCheckedChange={(value) => onCheckedChange(value === true)} />
    </Field>
  );
}

// a text box bound to one key of a record
export function RecordTextField({ label, field, record, onChange, required, inputClassName, span, ...input }) {
  return (
    <Field label={label} required={required} span={span}>
      <Input data-allow-text="" required={required} className={inputClassName} value={record[field] || ''}
        onChange={(event) => onChange(field, event.target.value)} {...input} />
    </Field>
  );
}

// a button that sits in a cell of a line of fields, level with the boxes
export function ButtonCell({ children }) {
  return <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">{children}</div>;
}
