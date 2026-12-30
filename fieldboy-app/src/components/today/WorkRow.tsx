import { BriefcaseBusiness, CircleCheck, ClipboardList, MapPin } from 'lucide-react-native';
import { View } from 'react-native';
import { ToneBadge } from '@/components/common/ToneBadge';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { TONES, type Tone } from '@/constants/tones';
import { clockTime } from '@/lib/times';
import { cn } from '@/lib/utils';
import { periodText, type WorkItem } from '@/lib/workday';

type Look = { tone: Tone; text: string };

const TASK_LOOKS: Record<WorkItem['state'], Look> = {
  running: { tone: 'orange', text: 'Pending' },
  done: { tone: 'green', text: 'Done' },
  replaced: { tone: 'grey', text: 'Not finished' },
};
const DUTY_LOOKS: Record<WorkItem['state'], Look> = {
  running: { tone: 'blue', text: 'On duty now' },
  done: { tone: 'grey', text: 'Ended' },
  replaced: { tone: 'grey', text: 'Ended' },
};

export function WorkRow({ item, isLast }: { item: WorkItem; isLast: boolean }) {
  const { tone, text } = (item.isDuty ? DUTY_LOOKS : TASK_LOOKS)[item.state];
  const taskIcon = item.state === 'done' ? CircleCheck : ClipboardList;
  return (
    <View className={cn('flex-row gap-3 py-2.5', !isLast && 'border-b border-border')}>
      <View className={cn('h-8 w-8 items-center justify-center rounded-full', TONES[tone].tint)}>
        <Icon as={item.isDuty ? BriefcaseBusiness : taskIcon} size={16} className={TONES[tone].text} />
      </View>
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-start justify-between gap-2">
          <Text className="flex-1 text-[15px] font-semibold">{item.isDuty ? 'Duty' : item.title}</Text>
          <ToneBadge tone={tone} text={text} />
        </View>
        {item.place !== '' && (
          <View className="flex-row items-center gap-1.5">
            <Icon as={MapPin} size={13} className="text-muted-foreground" />
            <Text className="flex-1 text-[13px] text-muted-foreground">{item.place}</Text>
          </View>
        )}
        <Text className="text-[13px] text-muted-foreground">{periodText(item, clockTime)}</Text>
      </View>
    </View>
  );
}
