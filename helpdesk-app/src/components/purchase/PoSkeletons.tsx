import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

const CARDS = [0, 1, 2, 3, 4, 5];
const FACTS = [0, 1, 2, 3];

/** In the place of the purchase orders, in the shape of PoCard. */
export function PoCardsSkeleton() {
  return (
    <SkeletonGroup label="Loading the purchase orders">
      <View className="gap-2">
        {CARDS.map((card) => (
          <Card key={card} className="gap-2.5 px-3 py-3">
            <View className="flex-row items-center gap-2">
              <Skeleton className="w-20" />
              <Skeleton className="w-16" />
              <Skeleton className="ml-auto h-5 w-14" />
            </View>
            <View className="flex-row justify-between">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-20" />
            </View>
            <Skeleton className="w-2/3" />
          </Card>
        ))}
      </View>
    </SkeletonGroup>
  );
}

function FactShapes() {
  return FACTS.map((fact) => (
    <View key={fact} className="flex-row gap-3">
      <Skeleton className="w-24" />
      <Skeleton className="w-36" />
    </View>
  ));
}

/** In the place of an opening purchase order: its total, its items and its vendor. */
export function PoSkeleton() {
  return (
    <SkeletonGroup label="Opening the purchase order">
      <View className="gap-3 p-3">
        <Card className="gap-3 px-3">
          <View className="flex-row items-center justify-between">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-5 w-16" />
          </View>
          <FactShapes />
        </Card>
        <Card className="gap-3 px-3">
          <Skeleton className="w-16" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="w-1/2" />
        </Card>
        <Card className="gap-3 px-3">
          <Skeleton className="w-16" />
          <FactShapes />
        </Card>
      </View>
    </SkeletonGroup>
  );
}
