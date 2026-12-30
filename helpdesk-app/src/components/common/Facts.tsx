import { View } from 'react-native';
import { Text } from '@/components/ui/text';

export interface Fact {
  label: string;
  value: string | null;
}

/** Label and value in a line; the ones without a value are left out. */
export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <View className="gap-1.5">
      {facts
        .filter((fact) => fact.value)
        .map((fact) => (
          <View key={fact.label} className="flex-row gap-3">
            <Text className="w-28 text-[13px] text-muted-foreground">{fact.label}</Text>
            <Text selectable className="flex-1 text-[13px] font-medium">
              {fact.value}
            </Text>
          </View>
        ))}
    </View>
  );
}
