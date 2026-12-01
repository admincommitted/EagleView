import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, ComboInput, Input, Label, SelectBox } from '@/components/ui';

const ROUND_OFF_OPTIONS = [{ value: '1', label: 'Round Off' }, { value: '0', label: 'No round off' }];
export function RoundOffSelect({ head, setField, id }) {
  return <SelectBox id={id} options={ROUND_OFF_OPTIONS} value={String(head.roundOff)} onValueChange={(value) => setField('roundOff', Number(value))} />;
}
// as the first box of a Field these wrappers float its label like a plain box
RoundOffSelect.floatsLabel = true;

// the line of buttons after a line of fields; it lines up with the floating boxes beside it
export const BUTTON_CELL = 'tw:flex tw:flex-wrap tw:items-end tw:gap-2 tw:pt-2';

export function ReadOnlyBox({ value, title, placeholder, className, id }) {
  return <Input id={id} readOnly value={value} title={title} placeholder={placeholder} className={className} />;
}
ReadOnlyBox.floatsLabel = true;

export function CheckField({ label, checked, onCheckedChange, disabled, className }) {
  return (
    <Label className={cn('tw:h-[22px] tw:cursor-pointer tw:gap-1.5 tw:text-[11px] tw:font-semibold', disabled && 'tw:cursor-default tw:opacity-55', className)}>
      <Checkbox checked={!!checked} disabled={disabled} onCheckedChange={(value) => onCheckedChange(value === true)} /> {label}
    </Label>
  );
}

// a small set of buttons where one is chosen (in place of radio buttons); options: [[value, label]]
export function ChoiceButtons({ options, value, onChange, className }) {
  return (
    <span className={cn('tw:inline-flex tw:gap-1', className)}>
      {options.map(([optionValue, label]) => (
        <Button key={optionValue} size="sm" variant={value === optionValue ? 'default' : 'ghost'} className="tw:h-4 tw:px-1 tw:text-[10.5px]" onClick={() => onChange(optionValue)}>{label}</Button>
      ))}
    </span>
  );
}

const TONE = { bad: 'tw:text-destructive', ok: 'tw:text-success' };
// msg: { t: text, bad, ok }
export function StatusText({ msg, className }) {
  if (!msg) return null;
  return <span className={cn('tw:text-entry tw:font-bold', TONE[msg.bad ? 'bad' : msg.ok ? 'ok' : ''] || 'tw:text-foreground', className)}>{msg.t}</span>;
}

const SEARCH_DELAY_MS = 250;

// type-ahead whose list comes from the server: searches once minChars are typed, Enter / click picks
export function RemoteCombo({ value, onText, onPick, search, getValue, renderOption, minChars = 2, placeholder, required, disabled, className, id }) {
  const [options, setOptions] = useState([]);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const ask = (text) => {
    clearTimeout(timer.current);
    if (String(text).trim().length < minChars) { setOptions([]); return; }
    timer.current = setTimeout(async () => {
      try { setOptions((await search(text)) || []); } catch { setOptions([]); }
    }, SEARCH_DELAY_MS);
  };
  return (
    <ComboInput id={id} value={value} options={options} filter={() => true} getValue={getValue} renderOption={renderOption} limit={500}
      onValueChange={(text) => { onText(text); ask(text); }} onSelect={onPick}
      placeholder={placeholder} required={required && !value} disabled={disabled} className={className} listClassName="tw:min-w-[280px]" />
  );
}
RemoteCombo.floatsLabel = true;
