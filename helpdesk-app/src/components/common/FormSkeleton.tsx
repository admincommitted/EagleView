import { View } from 'react-native';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';

const FIELDS = [0, 1, 2, 3];

/** In the place of a form whose values are still coming. */
export function FormSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label}>
      <View className="gap-4 p-3">
        {FIELDS.map((field) => (
          <View key={field} className="gap-2">
            <Skeleton className="w-20" />
            <Skeleton className="h-10 rounded-lg" />
          </View>
        ))}
      </View>
    </SkeletonGroup>
  );
}
