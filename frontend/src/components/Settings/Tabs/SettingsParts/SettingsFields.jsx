import { cn } from '@/lib/utils';
import { Checkbox, ComboInput, Field, FieldGrid, Input, PasswordInput, SelectBox, Textarea } from '@/components/ui';

const valueOf = (setting, values) => (typeof setting === 'function' ? setting(values) : setting);

// The box itself is the Field's first child, so the Field floats its label on it.
function fieldControl({ field, values, onChange }) {
  const { kind = 'text', name, required, maxLength, controlClassName } = field;
  const value = values[name] ?? '';
  const change = (next) => onChange(name, field.clean ? field.clean(next) : next);
  const common = {
    name, required, value,
    placeholder: valueOf(field.placeholder, values),
    'aria-invalid': valueOf(field.invalid, values) || undefined,
    className: controlClassName,
  };
  const typed = (event) => change(field.upper ? event.target.value.toUpperCase() : event.target.value);

  if (kind === 'checkbox') return <Checkbox checked={Boolean(values[name])} onCheckedChange={(checked) => onChange(name, checked === true)} />;
  if (kind === 'select') return <SelectBox {...common} className={cn('tw:w-full', controlClassName)} options={field.options} onValueChange={change} />;
  if (kind === 'combo') return <ComboInput {...common} options={field.options} upper={field.upper} onValueChange={change} />;
  if (kind === 'textarea') return <Textarea {...common} data-allow-text="" rows={field.rows || 3} maxLength={maxLength} onChange={typed} />;
  if (kind === 'password' && field.revealable) return <PasswordInput {...common} leftIcon={field.leftIcon} onChange={typed} />;
  if (kind === 'password') return <Input {...common} type="password" leftIcon={field.leftIcon} data-allow-text="" onChange={typed} />;
  return (
    <Input {...common} type={kind === 'email' || kind === 'number' ? kind : 'text'} leftIcon={field.leftIcon} data-allow-text=""
      maxLength={maxLength} onChange={typed} />
  );
}

/**
 * Settings boxes driven by a config array, laid out on the field grid (one cell per box).
 * field: { name, label, kind: 'text' | 'email' | 'number' | 'password' | 'select' | 'combo' | 'textarea' | 'checkbox',
 *          required, placeholder, note, invalid, options, rows, maxLength, upper, clean(text), revealable (password with
 *          a show button), leftIcon, hint (an (i) tip beside the box), span (columns, only for a long text box), controlClassName }
 * placeholder / note / invalid may be functions of the values. onChange(name, value) gets the plain value.
 */
export function SettingsFields({ fields, values, onChange, className }) {
  return (
    <FieldGrid className={className}>
      {fields.map((field) => (
        <Field key={field.name} label={field.label} required={field.required} hint={field.hint} note={valueOf(field.note, values)} span={field.span}>
          {fieldControl({ field, values, onChange })}
        </Field>
      ))}
    </FieldGrid>
  );
}
