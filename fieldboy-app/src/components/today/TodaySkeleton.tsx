import { View } from 'react-native';
import { Skeleton } from '@/components/ui/skeleton';

const ROWS = [1, 2, 3, 4, 5, 6];

export function TodaySkeleton() {
  return (
    <View accessibilityLabel="Loading today" className="gap-3 p-3">
      <View className="flex-row gap-2">
        {ROWS.slice(0, 3).map((tile) => (
          <Skeleton key={tile} className="h-[62px] flex-1 rounded-xl" />
        ))}
      </View>
      {ROWS.map((row) => (
        <Skeleton key={row} className="h-9 rounded-lg" />
      ))}
    </View>
  );
}
