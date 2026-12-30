import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { FormField } from './FormField';

interface TextFieldProps extends ComponentProps<typeof Input> {
  label?: string;
  error?: string;
  icon?: LucideIcon;
  /** shown inside the box on the right, such as the show-password button */
  action?: ReactNode;
}

export function TextField({ label, error, icon, action, className, ...inputProps }: TextFieldProps) {
  return (
    <FormField label={label} error={error}>
      <View className="justify-center">
        <Input
          accessibilityLabel={label}
          className={cn(icon && 'pl-9', action && 'pr-10', error && 'border-destructive', className)}
          {...inputProps}
        />
        {icon && (
          <View pointerEvents="none" className="absolute left-3">
            <Icon as={icon} size={16} className="text-muted-foreground" />
          </View>
        )}
        {action && <View className="absolute right-0.5">{action}</View>}
      </View>
    </FormField>
  );
}
