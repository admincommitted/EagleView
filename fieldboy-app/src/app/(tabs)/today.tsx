import { Route, Send } from 'lucide-react-native';
import { FlatList, View } from 'react-native';
import { EmptyMessage } from '@/components/common/EmptyMessage';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';
import { DayNumbers } from '@/components/today/DayNumbers';
import { PingRow } from '@/components/today/PingRow';
import { TodaySkeleton } from '@/components/today/TodaySkeleton';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useAction } from '@/hooks/useAction';
import { useTodayPings } from '@/hooks/useTodayPings';
import { travelledKm } from '@/lib/distance';
import { sendWaiting } from '@/services/pingSender';
import { useAuthStore } from '@/store/authStore';
import { useDutyStore } from '@/store/dutyStore';

export default function TodayScreen() {
  const agentId = useAuthStore((state) => state.agent?.id ?? '');
  const pings = useTodayPings(agentId);
  const totals = useDutyStore((state) => state.totals);
  const { isBusy, run } = useAction();
  const bottomSpace = useTabBarSpace();

  const sendNow = () =>
    run(async () => {
      await sendWaiting();
      const { sendProblem } = useDutyStore.getState();
      if (sendProblem) throw new Error(sendProblem);
    });

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Today" />
      {!pings && <TodaySkeleton />}
      {pings && (
        <FlatList
          data={pings}
          keyExtractor={(ping) => String(ping.id)}
          renderItem={({ item }) => <PingRow ping={item} />}
          contentContainerStyle={{ paddingBottom: bottomSpace }}
          ListHeaderComponent={
            <View className="gap-3 p-3">
              <DayNumbers
                numbers={[
                  { label: 'Km today', value: travelledKm(pings).toFixed(1), tone: 'blue' },
                  { label: 'Sent', value: String(totals.sent), tone: 'green' },
                  { label: 'Waiting', value: String(totals.waiting), tone: totals.waiting > 0 ? 'orange' : 'grey' },
                ]}
              />
              {totals.waiting > 0 && (
                <Button icon={Send} variant="outline" isLoading={isBusy} onPress={sendNow}>
                  <Text>Send now</Text>
                </Button>
              )}
            </View>
          }
          ListEmptyComponent={<EmptyMessage icon={Route} text="No location yet today. Start your duty on Home." />}
        />
      )}
    </View>
  );
}
