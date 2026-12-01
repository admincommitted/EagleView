import { X } from 'lucide-react';
import { Checkbox, DataTable, Field, Section } from '@/components/ui';
import { cn } from '@/lib/utils';

export function Panel({ title, actions, className, bodyClassName, children }) {
  return (
    <Section title={title} actions={actions} className={className} bodyClassName={cn('tw:pt-1 tw:pb-0.5', bodyClassName)}>
      {children}
    </Section>
  );
}

// a grid cell for the button(s) of a line of fields, level with the floating boxes beside it
export function ActionCell({ className, children }) {
  return <div className={cn('tw:flex tw:items-end tw:gap-2 tw:pt-2', className)}>{children}</div>;
}

// a tick drawn as a box of the field grid (same height as the other boxes, label inside)
export function CheckField({ label, checked, onCheckedChange, className }) {
  return (
    <Field label={label} className={className}>
      <Checkbox checked={Boolean(checked)} onCheckedChange={(value) => onCheckedChange(value === true)} />
    </Field>
  );
}

export function RemovableChip({ onRemove, children }) {
  return (
    <span className="tw:inline-flex tw:items-center tw:gap-1 tw:rounded-md tw:border tw:border-primary/25 tw:bg-background tw:px-1.5 tw:py-0.5 tw:text-[11px]">
      {children}
      <X role="button" aria-label="Remove" className="tw:size-2.5 tw:cursor-pointer tw:text-destructive" onClick={onRemove} />
    </span>
  );
}

const MESSAGE_TONE = { error: 'tw:text-destructive', success: 'tw:text-success', info: 'tw:text-foreground' };

export function StatusMessage({ message, className }) {
  if (!message) return null;
  return <span className={cn('tw:text-[11px] tw:font-bold', MESSAGE_TONE[message.tone || 'info'], className)}>{message.text}</span>;
}

export function GridPanel({ title, actions, heightClassName = 'tw:max-h-[320px]', ...tableProps }) {
  return (
    <Panel title={title} actions={actions}>
      <DataTable containerClassName={heightClassName} {...tableProps} />
    </Panel>
  );
}
