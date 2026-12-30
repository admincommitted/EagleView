import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonGroup } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const BUBBLES = [
  { isMine: true, size: 'h-12 w-3/4' },
  { isMine: false, size: 'h-9 w-1/2' },
  { isMine: false, size: 'h-14 w-2/3' },
  { isMine: true, size: 'h-9 w-2/5' },
];

/** Grey cards in the shape of TicketRow, for use inside a SkeletonGroup. */
export function TicketRowShapes({ count }: { count: number }) {
  return (
    <View className="gap-2">
      {Array.from({ length: count }, (_, row) => (
        <Card key={row} className="gap-2 border-l-4 px-3 py-3">
          <View className="flex-row items-center gap-2">
            <Skeleton className="w-16" />
            <Skeleton className="w-28" />
            <Skeleton className="ml-auto w-10" />
          </View>
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="w-1/2" />
          <View className="flex-row gap-1.5">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-14" />
          </View>
        </Card>
      ))}
    </View>
  );
}

/** In the place of the ticket list. */
export function TicketListSkeleton() {
  return (
    <SkeletonGroup label="Loading the tickets">
      <TicketRowShapes count={6} />
    </SkeletonGroup>
  );
}

/** In the place of an opening ticket: its subject and chips, the two view buttons and the conversation. */
export function TicketSkeleton() {
  return (
    <SkeletonGroup label="Opening the ticket">
      <View className="gap-2.5 border-b border-border px-3 py-3">
        <Skeleton className="h-4 w-4/5" />
        <View className="flex-row gap-1.5">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-5 w-14" />
        </View>
        <View className="flex-row gap-2">
          <Skeleton className="h-8 flex-1 rounded-lg" />
          <Skeleton className="h-8 flex-1 rounded-lg" />
        </View>
      </View>
      <View className="gap-3 p-3">
        {BUBBLES.map((bubble, index) => (
          <Skeleton key={index} className={cn('rounded-2xl', bubble.size, bubble.isMine ? 'self-end' : 'self-start')} />
        ))}
      </View>
    </SkeletonGroup>
  );
}
