import { useState } from 'react';
import { Keyboard, ScrollView, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBottomInset } from '@/hooks/useBottomInset';
import { cn } from '@/lib/utils';
import { FormField } from './FormField';

const LIST_MAX_HEIGHT = 260;
const SCREEN_EDGE = 12;

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps {
  label?: string;
  error?: string;
  placeholder: string;
  options: SelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function SelectField({ label, error, placeholder, options, value, onChange, disabled }: SelectFieldProps) {
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const [width, setWidth] = useState(0);
  const keepWidth = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  return (
    <FormField label={label} error={error}>
      <Select
        value={options.find((option) => option.value === value)}
        onValueChange={(option) => option && onChange(option.value)}
        onOpenChange={(isOpen) => isOpen && Keyboard.dismiss()}
        disabled={disabled}
      >
        <SelectTrigger
          accessibilityLabel={label ?? placeholder}
          disabled={disabled}
          onLayout={keepWidth}
          className={cn(error && 'border-destructive')}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent
          style={{ width }}
          insets={{
            top: insets.top + SCREEN_EDGE,
            bottom: bottomInset + SCREEN_EDGE,
            left: SCREEN_EDGE,
            right: SCREEN_EDGE,
          }}
        >
          <ScrollView style={{ maxHeight: LIST_MAX_HEIGHT }}>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value} label={option.label} />
            ))}
          </ScrollView>
        </SelectContent>
      </Select>
    </FormField>
  );
}
