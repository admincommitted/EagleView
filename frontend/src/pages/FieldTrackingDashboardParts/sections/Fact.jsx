import { cn } from '@/lib/utils';

/** One small fact in a line: icon, what it is (when the icon alone does not say it), its value. */
export default function Fact({ label, icon: Icon, iconClass = 'tw:text-primary', value }) {
  return (
    <span className="tw:inline-flex tw:items-center tw:gap-1.5 tw:text-entry tw:whitespace-nowrap tw:text-muted-foreground">
      <Icon className={cn('tw:size-3.5 tw:shrink-0', iconClass)} /> {label}
      <b className="tw:text-[13px] tw:text-foreground">{value}</b>
    </span>
  );
}
