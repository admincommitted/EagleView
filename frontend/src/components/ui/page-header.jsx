import { cn } from '@/lib/utils';

/**
 * The one heading every screen starts with: a small icon box, the title with a short line under it, and the screen's
 * buttons at the right end (they go under the title on a phone). It adds no margin of its own - the page puts a
 * gap between it and what follows (see Page).
 */
export function PageHeader({ icon: Icon, title, subtitle, actions, className }) {
  return (
    <div className={cn('page-header tw:flex tw:min-w-0 tw:shrink-0 tw:flex-col tw:gap-2 tw:sm:flex-row tw:sm:items-center tw:sm:justify-between', className)}>
      <div className="tw:flex tw:min-w-0 tw:items-center tw:gap-2.5">
        {Icon && (
          <span className="tw:flex tw:size-8 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-md tw:bg-primary tw:text-primary-foreground">
            <Icon className="tw:size-4.5" />
          </span>
        )}
        <div className="tw:min-w-0">
          <h2 className="tw:m-0 tw:truncate tw:text-base tw:leading-tight tw:font-bold tw:tracking-normal tw:normal-case tw:text-foreground">{title}</h2>
          {/* a div, so a subtitle may hold a badge or a link as well as text */}
          {subtitle && <div className="tw:m-0 tw:truncate tw:text-[11px] tw:leading-4 tw:normal-case tw:text-muted-foreground">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="tw:flex tw:min-w-0 tw:flex-wrap tw:items-center tw:gap-2 tw:sm:justify-end">{actions}</div>}
    </div>
  );
}

/** A screen: the header and the blocks under it, 12px apart, with no padding of its own (the main area has it). */
export function Page({ className, children, ...props }) {
  return (
    <div className={cn('tw:flex tw:min-w-0 tw:flex-col tw:gap-3', className)} {...props}>
      {children}
    </div>
  );
}
