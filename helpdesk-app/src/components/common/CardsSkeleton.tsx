import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

const CARDS = [0, 1, 2, 3, 4, 5];

/** In the place of a list of small cards: a code with its status, a name and a smaller line. */
export function CardsSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label}>
      <View className="gap-2">
        {CARDS.map((card) => (
          <Card key={card} className="gap-2.5 px-3 py-3">
            <View className="flex-row items-center gap-2">
              <Skeleton className="w-20" />
              <Skeleton className="w-16" />
              <Skeleton className="ml-auto h-5 w-14" />
            </View>
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="w-2/3" />
          </Card>
        ))}
      </View>
    </SkeletonGroup>
  );
}
