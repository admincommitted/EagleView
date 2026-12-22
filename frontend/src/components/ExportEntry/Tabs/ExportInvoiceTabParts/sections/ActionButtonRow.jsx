import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';

// The action bar under an entry form. Buttons come in groups, split by a thin line:
//   main  - Save (the one filled button) and Modify
//   tools - Clear, Duplicate, Arrange ... plain buttons, the colour only on the icon
//   check - Validate Job / Update Exchange Rate
//   danger - the Delete buttons, at the right end, away from Save
// buttons: [{ label, icon, group, tone, title, onClick }]; tone colours the icon (success / warning / primary).
// children (the "New item - Save adds it" note) come first, as a small badge.
const GROUP_ORDER = ['main', 'tools', 'check', 'danger'];
const ICON_TONE = {
  success: 'tw:text-success', warning: 'tw:text-warning', primary: 'tw:text-primary', destructive: 'tw:text-destructive',
};

function ActionButton({ button, filled }) {
  const { label, icon: Icon, group, tone, onClick, title } = button;
  const variant = filled ? 'default' : group === 'danger' ? 'destructive' : 'outline';
  return (
    <Button variant={variant} title={title} onClick={() => onClick()} className="tw:min-w-0">
      <Icon className={cn(!filled && group !== 'danger' && ICON_TONE[tone || 'primary'])} /> {label}
    </Button>
  );
}

export default function ActionButtonRow({ buttons, className, children }) {
  const groups = GROUP_ORDER
    .map((name) => ({ name, list: buttons.filter((button) => (button.group || 'tools') === name) }))
    .filter((group) => group.list.length);
  return (
    <div className={cn('tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-1.5 tw:bg-accent/40 tw:px-2.5 tw:py-1.5', className)}>
      {children}
      {groups.map(({ name, list }, index) => (
        <Fragment key={name}>
          {index > 0 && name !== 'danger' && <span aria-hidden className="tw:h-4 tw:w-px tw:bg-border" />}
          <div className={cn('tw:flex tw:flex-wrap tw:items-center tw:gap-1.5', name === 'danger' && 'tw:ml-auto')}>
            {list.map((button, position) => <ActionButton key={button.label} button={button} filled={name === 'main' && position === 0} />)}
          </div>
        </Fragment>
      ))}
    </div>
  );
}
