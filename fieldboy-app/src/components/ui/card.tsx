import { Text, TextClassContext } from '@/components/ui/text';
import { TONES, type Tone } from '@/constants/tones';
import { cn } from '@/lib/utils';
import { View } from 'react-native';

type CardProps = React.ComponentProps<typeof View> &
  React.RefAttributes<View> & {
    /** the colour of a thick left edge, such as that of a status */
    tone?: Tone;
  };

function Card({ className, tone, ...props }: CardProps) {
  return (
    <TextClassContext.Provider value="text-card-foreground">
      <View
        className={cn(
          'bg-card border-border flex flex-col gap-2 rounded-xl border py-3 shadow-sm shadow-blue-950/20',
          tone && TONES[tone].edge,
          className,
        )}
        {...props}
      />
    </TextClassContext.Provider>
  );
}

function CardHeader({ className, ...props }: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  return <View className={cn('flex flex-col gap-1 px-3', className)} {...props} />;
}

function CardTitle({ className, ref, ...props }: React.ComponentProps<typeof Text> & React.RefAttributes<typeof Text>) {
  return (
    <Text ref={ref} role="heading" aria-level={3} className={cn('font-semibold leading-none', className)} {...props} />
  );
}

function CardDescription({
  className,
  ...props
}: React.ComponentProps<typeof Text> & React.RefAttributes<typeof Text>) {
  return <Text className={cn('text-muted-foreground text-sm', className)} {...props} />;
}

function CardContent({ className, ...props }: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  return <View className={cn('px-3', className)} {...props} />;
}

function CardFooter({ className, ...props }: React.ComponentProps<typeof View> & React.RefAttributes<View>) {
  return <View className={cn('flex flex-row items-center px-3', className)} {...props} />;
}

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
