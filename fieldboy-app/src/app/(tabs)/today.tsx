import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { ClipboardList, Send } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { TitledCard } from '@/components/common/TitledCard';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';
import { WorkRow } from '@/components/today/WorkRow';
import { DayNumbers } from '@/components/today/DayNumbers';
import { TodaySkeleton } from '@/components/today/TodaySkeleton';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useAction } from '@/hooks/useAction';
import { useTodayPings } from '@/hooks/useTodayPings';
import { travelledKm } from '@/lib/distance';
import { durationText, toWorkday } from '@/lib/workday';
import { sendWaiting } from '@/services/pingSender';
import { useAuthStore } from '@/store/authStore';
import { readToday, useDayStore } from '@/store/dayStore';
import { useDutyStore } from '@/store/dutyStore';

export default function TodayScreen() {
  const agentId = useAuthStore((state) => state.agent?.id ?? '');
  const pings = useTodayPings(agentId);
  const events = useDayStore((state) => state.events);
  const { totals, startedAt } = useDutyStore();
  const { isBusy, run } = useAction();
  const bottomSpace = useTabBarSpace();

  // read again at each visit: the tab stays open over midnight
  useFocusEffect(
    useCallback(() => {
      void readToday();
    }, []),
  );

  const sendNow = () =>
    run(async () => {
      await sendWaiting();
      const { sendProblem, hasNoInternet } = useDutyStore.getState();
      if (hasNoInternet) throw new Error('No internet now. They go by themselves when it is back.');
      if (sendProblem) throw new Error(sendProblem);
    });

  const workday = events && toWorkday(events, startedAt);

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Today" />
      {(!pings || !workday) && <TodaySkeleton />}
      {pings && workday && (
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomSpace }}>
          <DayNumbers
            numbers={[
              { label: 'Tasks done', value: String(workday.tasksDone), tone: 'green' },
              { label: 'On duty', value: durationText(workday.dutyMs), tone: 'blue' },
              { label: 'Km today', value: travelledKm(pings).toFixed(1), tone: 'purple' },
            ]}
          />
          {totals.waiting > 0 && (
            <TitledCard title="Not sent yet">
              <Text className="text-[13px] text-muted-foreground">
                {totals.waiting} locations are kept on this phone. They go by themselves when the internet is back.
              </Text>
              <Button icon={Send} variant="outline" isLoading={isBusy} onPress={sendNow}>
                <Text>Send now</Text>
              </Button>
            </TitledCard>
          )}
          <TitledCard title="Work today">
            {workday.items.length === 0 && (
              <EmptyMessage icon={ClipboardList} text="Nothing yet today. Your duty and tasks are listed here." />
            )}
            <View>
              {workday.items.map((item, index) => (
                <WorkRow key={item.id} item={item} isLast={index === workday.items.length - 1} />
              ))}
            </View>
          </TitledCard>
        </ScrollView>
      )}
    </View>
  );
}
