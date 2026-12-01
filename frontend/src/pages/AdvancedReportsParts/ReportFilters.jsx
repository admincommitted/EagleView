import { cn } from '@/lib/utils';
import { Button, Field, fieldGridClass, Input, NumberInput } from '@/components/ui';

export default function ReportFilters({ text, onTextChange, minAmount, onMinAmountChange, onClear, onReload }) {
  return (
    <div className={cn(fieldGridClass(), 'tw:border-b tw:border-border tw:bg-page tw:px-5 tw:pt-1.5 tw:pb-3')}>
      <Field label="Client / job / head contains">
        <Input data-allow-text="" value={text} placeholder="e.g. Maersk" onChange={(event) => onTextChange(event.target.value)} />
      </Field>
      <Field label="Minimum amount (₹)">
        <NumberInput value={minAmount} placeholder="0" negative onValueChange={onMinAmountChange} />
      </Field>
      <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
        <Button onClick={onClear}>Clear</Button>
        <Button variant="default" onClick={onReload}>Reload</Button>
      </div>
    </div>
  );
}
