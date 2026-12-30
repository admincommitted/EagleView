import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { Slot } from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Platform, View } from 'react-native';

const badgeVariants = cva(
  cn(
    'border-border group shrink-0 flex-row items-center justify-center gap-1 overflow-hidden rounded-md border px-1.5 py-0.5',
    Platform.select({
      web: 'focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive w-fit whitespace-nowrap transition-[color,box-shadow] focus-visible:ring-[3px] [&>svg]:pointer-events-none [&>svg]:size-3',
    }),
  ),
  {
    variants: {
      variant: {
        default: cn('bg-primary border-transparent', Platform.select({ web: '[a&]:hover:bg-primary/90' })),
        secondary: cn('bg-secondary border-transparent', Platform.select({ web: '[a&]:hover:bg-secondary/90' })),
        destructive: cn('bg-destructive border-transparent', Platform.select({ web: '[a&]:hover:bg-destructive/90' })),
        info: 'border-transparent bg-blue-50 dark:bg-blue-950',
        success: 'border-transparent bg-green-50 dark:bg-green-950',
        warning: 'border-transparent bg-orange-50 dark:bg-orange-950',
        danger: 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950',
        neutral: 'border-transparent bg-muted',
        plain: 'bg-card',
        outline: Platform.select({ web: '[a&]:hover:bg-accent [a&]:hover:text-accent-foreground' }),
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const badgeTextVariants = cva('text-[11px] font-semibold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      secondary: 'text-secondary-foreground',
      destructive: 'text-white',
      info: 'text-blue-700 dark:text-blue-300',
      success: 'text-green-700 dark:text-green-300',
      warning: 'text-orange-700 dark:text-orange-300',
      danger: 'text-red-700 dark:text-red-300',
      neutral: 'text-muted-foreground',
      plain: 'text-muted-foreground',
      outline: 'text-foreground',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

type BadgeProps = React.ComponentProps<typeof View> &
  React.RefAttributes<View> & {
    asChild?: boolean;
  } & VariantProps<typeof badgeVariants>;

function Badge({ className, variant, asChild, ...props }: BadgeProps) {
  const Component = asChild ? Slot : View;
  return (
    <TextClassContext.Provider value={badgeTextVariants({ variant })}>
      <Component className={cn(badgeVariants({ variant }), className)} {...props} />
    </TextClassContext.Provider>
  );
}

export { Badge, badgeTextVariants, badgeVariants };
export type { BadgeProps };
