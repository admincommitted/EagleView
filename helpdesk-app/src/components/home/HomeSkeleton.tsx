import { View } from 'react-native';
import { CountTilesSkeleton } from '@/components/common/CountTilesSkeleton';
import { TicketRowShapes } from '@/components/tickets/TicketSkeletons';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

/** In the place of Home: the numbers and the tickets below them. */
export function HomeSkeleton({ tiles }: { tiles: number }) {
  return (
    <SkeletonGroup label="Loading Home">
      <View className="gap-3">
        <CountTilesSkeleton tiles={tiles} />
        <Skeleton className="h-4 w-28" />
        <TicketRowShapes count={4} />
      </View>
    </SkeletonGroup>
  );
}
