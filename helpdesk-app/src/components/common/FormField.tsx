import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';

interface FormFieldProps {
  label?: string;
  error?: string;
  children: ReactNode;
}

/** A label above any field, and what is wrong with it below. */
export function FormField({ label, error, children }: FormFieldProps) {
  return (
    <View className="gap-1.5">
      {Boolean(label) && <Label>{label}</Label>}
      {children}
      {Boolean(error) && <Text className="text-xs text-destructive">{error}</Text>}
    </View>
  );
}
