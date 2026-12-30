import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

const CARDS = [0, 1, 2];
const FACTS = [0, 1, 2, 3];

/** In the place of the assets, in the shape of AssetCard. */
export function AssetCardsSkeleton() {
  return (
    <SkeletonGroup label="Loading your assets">
      <View className="gap-3">
        {CARDS.map((card) => (
          <Card key={card} className="gap-3 px-3">
            <View className="gap-2">
              <View className="flex-row gap-2">
                <Skeleton className="w-16" />
                <Skeleton className="w-20" />
              </View>
              <Skeleton className="h-4 w-2/3" />
            </View>
            {FACTS.map((fact) => (
              <View key={fact} className="flex-row gap-3">
                <Skeleton className="w-24" />
                <Skeleton className="w-32" />
              </View>
            ))}
            <Skeleton className="h-8 rounded-lg" />
          </Card>
        ))}
      </View>
    </SkeletonGroup>
  );
}
