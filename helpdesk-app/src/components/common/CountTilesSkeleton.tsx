import { View } from 'react-native';
import { Skeleton } from '@/components/ui/skeleton';

/** In the place of CountTiles, inside a SkeletonGroup. */
export function CountTilesSkeleton({ tiles }: { tiles: number }) {
  return (
    <View className="flex-row gap-2">
      {Array.from({ length: tiles }, (_, tile) => (
        <View
          key={tile}
          className="flex-1 items-center gap-2 rounded-xl border border-border bg-card py-3 shadow-sm shadow-blue-950/20"
        >
          <Skeleton className="h-5 w-7" />
          <Skeleton className="h-2.5 w-12" />
        </View>
      ))}
    </View>
  );
}
