import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { TONES, type Tone } from '@/constants/tones';
import { cn } from '@/lib/utils';

export interface DayNumber {
  label: string;
  value: string;
  tone: Tone;
}

/** The numbers of the day side by side. */
export function DayNumbers({ numbers }: { numbers: DayNumber[] }) {
  return (
    <View className="flex-row gap-2">
      {numbers.map(({ label, value, tone }) => (
        <View
          key={label}
          className={cn(
            'flex-1 items-center rounded-xl border py-2 shadow-sm shadow-blue-950/20',
            TONES[tone].tint,
            TONES[tone].line,
          )}
        >
          <Text className={cn('text-xl font-bold', TONES[tone].text)}>{value}</Text>
          <Text className="text-[11px] font-medium text-muted-foreground">{label}</Text>
        </View>
      ))}
    </View>
  );
}
