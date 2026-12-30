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
import { fieldApi } from '@/services/fieldApi';
import { noteEvent } from '@/store/dayStore';
import { showToast } from '@/store/toastStore';
import { useWorkStore } from '@/store/workStore';
import type { FieldTask } from '@/types/field';

export function TaskCard({ agentId }: { agentId: string }) {
  const { task, setTask } = useWorkStore();
  const { isBusy, run } = useAction();

  const complete = (done: FieldTask) =>
    run(async () => {
      await fieldApi.completeTask(agentId);
      setTask(null);
      void noteEvent('taskDone', done.title, done.location);
      showToast('success', 'Task done. The office has been told.');
    });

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
      <Button icon={CircleCheck} isLoading={isBusy} onPress={() => complete(task)}>
        <Text>Task done</Text>
      </Button>
    </TitledCard>
  );
}
