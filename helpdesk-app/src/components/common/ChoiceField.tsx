import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { FormField } from './FormField';

interface ChoiceFieldProps<Value extends string> {
  label?: string;
  options: { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** Two or three choices side by side, one of them chosen. */
export function ChoiceField<Value extends string>({ label, options, value, onChange }: ChoiceFieldProps<Value>) {
  return (
    <FormField label={label}>
      <View className="flex-row gap-2">
        {options.map((option) => (
          <Button
            key={option.value}
            size="sm"
            className="flex-1"
            variant={option.value === value ? 'default' : 'outline'}
            aria-selected={option.value === value}
            onPress={() => onChange(option.value)}
          >
            <Text>{option.label}</Text>
          </Button>
        ))}
      </View>
    </FormField>
  );
}
