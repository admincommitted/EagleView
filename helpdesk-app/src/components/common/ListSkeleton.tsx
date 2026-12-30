import { View } from 'react-native';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

const ROWS = [0, 1, 2, 3, 4, 5];

/** In the place of a list of people or assets: a round picture and two lines in each row. */
export function ListSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label}>
      {ROWS.map((row) => (
        <View key={row} className="flex-row items-center gap-3 border-b border-border px-3 py-2.5">
          <Skeleton className="size-8 rounded-full" />
          <View className="flex-1 gap-1.5">
            <Skeleton className="w-1/2" />
            <Skeleton className="h-2.5 w-1/3" />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}
