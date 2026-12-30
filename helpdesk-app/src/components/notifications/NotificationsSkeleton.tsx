import { View } from 'react-native';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

const ROWS = [0, 1, 2, 3, 4, 5, 6];

/** In the place of the list, in the shape of NotificationRow. */
export function NotificationsSkeleton() {
  return (
    <SkeletonGroup label="Loading the notifications">
      {ROWS.map((row) => (
        <View key={row} className="flex-row gap-2.5 border-b border-border px-3 py-2.5">
          <Skeleton className="size-8 rounded-lg" />
          <View className="flex-1 gap-2 pt-1">
            <Skeleton className="w-3/4" />
            <Skeleton className="h-2.5 w-11/12" />
            <Skeleton className="h-2.5 w-1/3" />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}
