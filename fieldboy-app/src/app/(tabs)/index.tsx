import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { FloatingAddButton } from '@/components/common/AddButton';
import { Notice } from '@/components/common/Notice';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { ConnectionBadge } from '@/components/home/ConnectionBadge';
import { DutyCard } from '@/components/home/DutyCard';
import { SetupCard } from '@/components/home/SetupCard';
import { TaskCard } from '@/components/home/TaskCard';
import { useTabBarSpace } from '@/components/navigation/FloatingTabBar';
import { usePhoneSetup } from '@/hooks/usePhoneSetup';
import { useAuthStore } from '@/store/authStore';
import { useDutyStore } from '@/store/dutyStore';

const ADD_BUTTON_SPACE = 60;

export default function HomeScreen() {
  const agent = useAuthStore((state) => state.agent);
  const { sendProblem, totals } = useDutyStore();
  const { steps, fix, check } = usePhoneSetup();
  const bottomSpace = useTabBarSpace();

  if (!agent) return null;
  const waitingText = totals.waiting > 0 ? ` Saved on this phone to send later: ${totals.waiting}.` : '';

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={`Hello, ${agent.name}`} right={<ConnectionBadge />} />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomSpace + ADD_BUTTON_SPACE }}>
        {sendProblem !== '' && <Notice tone="error">{`${sendProblem}${waitingText}`}</Notice>}
        <DutyCard onAsked={check} />
        <SetupCard steps={steps} onFix={fix} />
        <TaskCard agentId={agent.id} />
      </ScrollView>
      <FloatingAddButton label="Tell the office a task" bottom={bottomSpace} onPress={() => router.push('/new-task')} />
    </View>
  );
}
