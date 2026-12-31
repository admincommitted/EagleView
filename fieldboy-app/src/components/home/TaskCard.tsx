import { CircleCheck, ClipboardList, MapPin } from 'lucide-react-native';
import { View } from 'react-native';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { TitledCard } from '@/components/common/TitledCard';
import { ToneBadge } from '@/components/common/ToneBadge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { PRIORITY_TONE } from '@/constants/field';
import { useAction } from '@/hooks/useAction';
import { clockTime } from '@/lib/times';
import { finishTask } from '@/services/officeTask';
import { useWorkStore } from '@/store/workStore';

export function TaskCard() {
  const task = useWorkStore((state) => state.task);
  const { isBusy, run } = useAction();

  if (!task) {
    return (
      <TitledCard title="Current task">
        <EmptyMessage icon={ClipboardList} text="No task right now. Press + to tell the office what you are doing." />
      </TitledCard>
    );
  }
  return (
    <TitledCard title="Current task" right={<ToneBadge tone={PRIORITY_TONE[task.priority]} text={task.priority} />}>
      <View className="gap-1">
        <Text className="text-[15px] font-semibold">{task.title}</Text>
        {task.location !== '' && (
          <View className="flex-row items-center gap-1.5">
            <Icon as={MapPin} size={14} className="text-muted-foreground" />
            <Text className="flex-1 text-[13px] text-muted-foreground">{task.location}</Text>
          </View>
        )}
        <Text className="text-xs text-muted-foreground">
          {task.isOwn ? 'Your own task' : 'From the office'}, {clockTime(task.receivedAt)}
        </Text>
      </View>
      <Button icon={CircleCheck} isLoading={isBusy} onPress={() => run(() => finishTask(task))}>
        <Text>Task done</Text>
      </Button>
    </TitledCard>
  );
}
