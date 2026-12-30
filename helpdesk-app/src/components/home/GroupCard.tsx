import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { TONES, type Tone } from '@/constants/tones';
import { cn } from '@/lib/utils';
import type { TicketGroup } from '@/lib/homeTickets';

const ROWS_SHOWN = 5;
const BAR_TONES: Tone[] = ['blue', 'purple', 'teal', 'orange', 'green'];

/** How the pending tickets are spread, with a bar for each person or category. */
export function GroupCard({ title, groups }: { title: string; groups: TicketGroup[] }) {
  const most = groups[0]?.total ?? 1;
  const hidden = groups.length - ROWS_SHOWN;
  return (
    <Card className="gap-2.5 px-3">
      <Text className="text-sm font-semibold">{title}</Text>
      {groups.slice(0, ROWS_SHOWN).map((group, index) => (
        <View key={group.name} className="gap-1">
          <View className="flex-row items-center gap-2">
            <Text numberOfLines={1} className="flex-1 text-[13px]">
              {group.name}
            </Text>
            {group.late > 0 && <Text className="text-xs font-medium text-destructive">{group.late} late</Text>}
            <Text className="min-w-5 text-right text-[13px] font-semibold">{group.total}</Text>
          </View>
          <View className="h-1.5 overflow-hidden rounded-full bg-muted">
            <View
              className={cn('h-full rounded-full', TONES[BAR_TONES[index]].bar)}
              style={{ width: `${(group.total / most) * 100}%` }}
            />
          </View>
        </View>
      ))}
      {hidden > 0 && <Text className="text-xs text-muted-foreground">and {hidden} more</Text>}
    </Card>
  );
}
