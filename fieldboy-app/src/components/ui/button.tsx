import { Icon } from '@/components/ui/icon';
import { TextClassContext } from '@/components/ui/text';
import { GRADIENT } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Platform, Pressable, StyleSheet } from 'react-native';

const buttonVariants = cva(
  cn(
    'group shrink-0 flex-row items-center justify-center gap-2 overflow-hidden rounded-lg shadow-none',
    Platform.select({
      web: "focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive whitespace-nowrap outline-none transition-all focus-visible:ring-[3px] disabled:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    }),
  ),
  {
    variants: {
      variant: {
        default: cn(
          'border border-[#5B93F7] bg-primary active:opacity-90',
          Platform.select({ web: 'hover:opacity-95' }),
        ),
        destructive: cn(
          'bg-destructive active:bg-destructive/90 dark:bg-destructive/60 shadow-sm shadow-black/5',
          Platform.select({
            web: 'hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40',
          }),
        ),
        outline: cn(
          'border-border bg-background active:bg-accent dark:bg-input/30 dark:border-input dark:active:bg-input/50 border shadow-sm shadow-black/5',
          Platform.select({
            web: 'hover:bg-accent dark:hover:bg-input/50',
          }),
        ),
        secondary: cn(
          'bg-secondary active:bg-secondary/80 shadow-sm shadow-black/5',
          Platform.select({ web: 'hover:bg-secondary/80' }),
        ),
        ghost: cn(
          'active:bg-accent dark:active:bg-accent/50',
          Platform.select({ web: 'hover:bg-accent dark:hover:bg-accent/50' }),
        ),
        link: '',
      },
      size: {
        default: cn('h-10 px-4', Platform.select({ web: 'has-[>svg]:px-3' })),
        sm: cn('h-8 gap-1.5 px-3', Platform.select({ web: 'has-[>svg]:px-2.5' })),
        lg: cn('h-11 px-5', Platform.select({ web: 'has-[>svg]:px-4' })),
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

const buttonTextVariants = cva(
  cn('text-foreground text-sm font-semibold', Platform.select({ web: 'pointer-events-none transition-colors' })),
  {
    variants: {
      variant: {
        default: 'text-primary-foreground',
        destructive: 'text-white',
        outline: cn(
          'group-active:text-accent-foreground',
          Platform.select({ web: 'group-hover:text-accent-foreground' }),
        ),
        secondary: 'text-secondary-foreground',
        ghost: 'group-active:text-accent-foreground',
        link: cn(
          'text-primary group-active:underline',
          Platform.select({ web: 'underline-offset-4 hover:underline group-hover:underline' }),
        ),
      },
      size: {
        default: '',
        sm: 'text-[13px]',
        lg: 'text-[15px]',
        icon: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

type ButtonProps = React.ComponentProps<typeof Pressable> &
  React.RefAttributes<typeof Pressable> &
  VariantProps<typeof buttonVariants> & {
    /** shown before the text; the spinner takes its place while loading */
    icon?: LucideIcon;
    /** shows a spinner and takes no more presses */
    isLoading?: boolean;
  };

const styles = StyleSheet.create({
  behindContent: { ...StyleSheet.absoluteFill, zIndex: -1 },
});

function Button({ className, variant, size, icon, isLoading = false, disabled, children, ...props }: ButtonProps) {
  const isMain = !variant || variant === 'default';
  const isOff = disabled || isLoading;
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant, size })}>
      <Pressable
        className={cn(isOff && 'opacity-50', buttonVariants({ variant, size }), className)}
        role="button"
        disabled={isOff}
        {...props}
      >
        {(state) => (
          <>
            {isMain && <LinearGradient colors={GRADIENT.button} style={styles.behindContent} />}
            {isLoading && <ActivityIndicator size="small" color={isMain ? 'white' : undefined} />}
            {icon && !isLoading && <Icon as={icon} size={16} />}
            {typeof children === 'function' ? children(state) : children}
          </>
        )}
      </Pressable>
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
