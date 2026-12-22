// The boxes of an asset's category (RAM, registration no., stamping due ...), drawn from the category's field list.
import { Checkbox, DateInput, Field, Input, SelectBox } from '@/components/ui';
import { ukDate } from './purchaseFormat';

/** Editable boxes for a category; values is { key: value }. */
export function DetailFields({ fields, values, onChange }) {
  if (!fields || !fields.length) return null;
  const set = (key) => (value) => onChange({ ...values, [key]: value });
  return (
    <div className="tw:grid tw:grid-cols-2 tw:gap-3 tw:md:grid-cols-3">
      {fields.map((field) => {
        const label = `${field.label}${field.required ? ' *' : ''}${field.alert ? ' (alert)' : ''}`;
        const value = values[field.key] ?? '';
        if (field.type === 'date') return <Field key={field.key} label={label} layout="col"><DateInput value={value} onValueChange={set(field.key)} /></Field>;
        if (field.type === 'select') {
          return (
            <Field key={field.key} label={label} layout="col">
              <SelectBox clearable clearLabel="(none)" options={field.options || []} value={value} onValueChange={(picked) => set(field.key)(picked || '')} />
            </Field>
          );
        }
        if (field.type === 'yesno') {
          return (
            <label key={field.key} className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:pt-5 tw:text-entry">
              <Checkbox checked={value === 'Yes'} onCheckedChange={(checked) => set(field.key)(checked === true ? 'Yes' : 'No')} /> {field.label}
            </label>
          );
        }
        return (
          <Field key={field.key} label={label} layout="col">
            <Input data-allow-text="" inputMode={field.type === 'number' ? 'decimal' : undefined} value={value}
              onChange={(event) => set(field.key)(field.type === 'number' ? event.target.value.replace(/[^\d.]/g, '') : event.target.value)} />
          </Field>
        );
      })}
    </div>
  );
}

/** Read-only label: value pairs of the filled boxes. */
export function DetailList({ fields, values }) {
  const filled = (fields || []).filter((field) => values && values[field.key]);
  if (!filled.length) return <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">No {fields && fields.length ? 'details filled' : 'extra boxes in this category'}.</p>;
  return (
    <div className="tw:grid tw:grid-cols-2 tw:gap-x-6 tw:gap-y-1 tw:md:grid-cols-3">
      {filled.map((field) => (
        <div key={field.key} className="tw:text-entry">
          <span className="tw:text-muted-foreground">{field.label}:</span>{' '}
          <b>{field.type === 'date' ? ukDate(values[field.key]) : values[field.key]}</b>
        </div>
      ))}
    </div>
  );
}

/** The one or two details that say most about an asset in a list (registration no., IP, IMEI, capacity ...). */
const KEY_DETAILS = ['registrationNo', 'ipAddress', 'imei1', 'capacityKva', 'capacity', 'tonnage', 'extensionNo', 'productName', 'ram'];
export function keyDetailText(asset) {
  let details = asset.details;
  if (typeof details === 'string') {
    try { details = JSON.parse(details || '{}'); } catch { details = {}; }
  }
  return KEY_DETAILS.filter((key) => details && details[key]).slice(0, 2).map((key) => details[key]).join(' · ');
}
