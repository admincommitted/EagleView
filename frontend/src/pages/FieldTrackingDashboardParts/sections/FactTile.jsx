import { cn } from '@/lib/utils';

export default function FactTile({ label, icon: Icon, iconClass = 'tw:text-primary', value, className }) {
  return (
    <div className={cn('tw:min-w-0 tw:rounded-xl tw:border tw:border-border tw:bg-background tw:px-3 tw:py-2', className)}>
      <div className="tw:flex tw:items-center tw:gap-1.5 tw:text-[11px] tw:text-muted-foreground"><Icon className={cn('tw:size-3.5 tw:shrink-0', iconClass)} /> {label}</div>
      <div className="tw:mt-0.5 tw:truncate tw:text-[14px] tw:font-bold tw:text-foreground">{value}</div>
    </div>
  );
}
