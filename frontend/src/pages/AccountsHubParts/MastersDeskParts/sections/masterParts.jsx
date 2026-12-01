import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Checkbox, Field, Input } from '@/components/ui';

// the record list on the left (300px, like the master screens' RecordList; on top on a phone), the form on the right
// list | form, like the Masters menu: master-screens keeps the form's field grids at 4 boxes per line (styles/tailwind.css)
export const TWO_PANE = 'master-screens tw:grid tw:grid-cols-1 tw:items-start tw:gap-3 tw:lg:grid-cols-[300px_minmax(0,1fr)]';

// one cell of a FieldGrid, label on the box border; hint = the note under the box; span only for long boxes (address)
export function FormField({ label, required, hint, span, className, children }) {
  return <Field label={label} required={required} note={hint} span={span} className={className}>{children}</Field>;
}

// a tick box as one cell of a FieldGrid: a box of the same height as the others with the label inside it; hint = (i) tip
export function CheckCell({ label, hint, checked, onCheckedChange, disabled, labelClassName }) {
  return (
    <Field label={label} hint={hint} labelClassName={labelClassName}>
      <Checkbox checked={!!checked} disabled={disabled} onCheckedChange={(value) => onCheckedChange(value === true)} />
    </Field>
  );
}

export function Stat({ label, children }) {
  return (
    <div className="tw:min-w-0">
      <div className="tw:text-[10px] tw:font-extrabold tw:text-muted-foreground tw:uppercase">{label}</div>
      <div className="tw:mt-px tw:text-[13px] tw:font-extrabold tw:text-foreground">{children}</div>
    </div>
  );
}

// the list on the left of a master screen
export function ListPanel({ title, count, search, onSearch, children, tools, placeholder = 'Search' }) {
  return (
    <div className="tw:flex tw:max-h-[calc(100vh-190px)] tw:min-h-0 tw:flex-col tw:rounded-lg tw:border tw:border-border tw:bg-card tw:lg:sticky tw:lg:top-2">
      <div className="tw:flex tw:items-center tw:gap-1.5 tw:border-b tw:border-border tw:px-2.5 tw:py-2">
        <span className="tw:text-[11px] tw:font-extrabold tw:tracking-wider tw:text-head tw:uppercase">{title}</span>
        <span className="tw:ml-auto tw:text-[10.5px] tw:text-muted-foreground">{count}</span>
      </div>
      <div className="tw:flex tw:flex-col tw:gap-1.5 tw:border-b tw:border-border tw:p-2">
        <Input data-allow-text leftIcon={Search} value={search} onChange={(event) => onSearch(event.target.value)} placeholder={placeholder} />
        {tools}
      </div>
      <div className="tw:flex-1 tw:overflow-y-auto">{children}</div>
    </div>
  );
}

export const listRowClass = (on) => cn('tw:cursor-pointer tw:border-b tw:border-l-[3px] tw:border-b-border/40 tw:px-2.5 tw:py-1.5', on ? 'tw:border-l-primary tw:bg-primary/10' : 'tw:border-l-transparent');
