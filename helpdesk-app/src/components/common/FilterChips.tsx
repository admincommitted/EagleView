import { ScrollView } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

interface FilterChipsProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

/** A line of small round buttons, one of them chosen; it scrolls sideways when it is too long. */
export function FilterChips({ options, value, onChange }: FilterChipsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 6 }}
    >
      {options.map((option) => {
        const isChosen = option.value === value;
        return (
          <Button
            key={option.value}
            size="sm"
            className="h-7 rounded-full"
            variant={isChosen ? 'default' : 'secondary'}
            aria-selected={isChosen}
            onPress={() => onChange(option.value)}
          >
            <Text>{option.label}</Text>
          </Button>
        );
      })}
    </ScrollView>
  );
}
