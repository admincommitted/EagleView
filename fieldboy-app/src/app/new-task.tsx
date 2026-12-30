import { useState } from 'react';
import { router } from 'expo-router';
import { MapPin, Send } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { ChoiceField } from '@/components/common/ChoiceField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { PRIORITIES } from '@/constants/field';
import { useAction } from '@/hooks/useAction';
import { fieldApi } from '@/services/fieldApi';
import { useAuthStore } from '@/store/authStore';
import { noteEvent } from '@/store/dayStore';
import { showToast } from '@/store/toastStore';
import { useWorkStore } from '@/store/workStore';
import type { Priority } from '@/types/field';

// the columns of the server hold 255 letters
const MAX_LENGTH = 250;
const UNKNOWN_PLACE = 'Field';
const PRIORITY_OPTIONS = PRIORITIES.map((priority) => ({ value: priority, label: priority }));

/** The field boy tells the office himself what he is doing. */
export default function NewTaskScreen() {
  const agent = useAuthStore((state) => state.agent);
  const { task, setTask } = useWorkStore();
  const { isBusy, run } = useAction();
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [priority, setPriority] = useState<Priority>('Normal');
  const [error, setError] = useState('');

  const send = async () => {
    const typedTitle = title.trim();
    if (!agent) return;
    if (!typedTitle) {
      setError('Write what the task is.');
      return;
    }
    const typedPlace = place.trim();
    const isSent = await run(() => fieldApi.reportTask(agent, typedTitle, typedPlace || UNKNOWN_PLACE, priority));
    if (!isSent) return;
    setTask({ title: typedTitle, location: typedPlace, priority, receivedAt: new Date().toISOString(), isOwn: true });
    void noteEvent('taskStarted', typedTitle, typedPlace);
    showToast('success', 'The office has been told.');
    router.back();
  };

  return (
    <FormPage>
      <ScreenHeader title="New task" showBack />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 12, gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        {task && (
          <Text className="text-[13px] text-muted-foreground">
            It takes the place of your present task: {task.title}
          </Text>
        )}
        <TextField
          label="What is the task?"
          error={error}
          value={title}
          onChangeText={(text) => {
            setTitle(text);
            setError('');
          }}
          placeholder="Duty payment, document pickup..."
          maxLength={MAX_LENGTH}
        />
        <TextField
          label="Where"
          icon={MapPin}
          value={place}
          onChangeText={setPlace}
          placeholder="IGI Cargo Terminal 1"
          maxLength={MAX_LENGTH}
        />
        <ChoiceField label="How urgent" options={PRIORITY_OPTIONS} value={priority} onChange={setPriority} />
      </ScrollView>
      <FormFooter>
        <Button icon={Send} isLoading={isBusy} onPress={send}>
          <Text>Tell the office</Text>
        </Button>
      </FormFooter>
    </FormPage>
  );
}
