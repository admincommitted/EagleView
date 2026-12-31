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
import { startOwnTask } from '@/services/officeTask';
import { useAuthStore } from '@/store/authStore';
import { useWorkStore } from '@/store/workStore';
import type { Priority } from '@/types/field';

// the columns of the server hold 255 letters
const MAX_LENGTH = 250;
const PRIORITY_OPTIONS = PRIORITIES.map((priority) => ({ value: priority, label: priority }));

/** The field boy tells the office himself what he is doing. */
export default function NewTaskScreen() {
  const agent = useAuthStore((state) => state.agent);
  const task = useWorkStore((state) => state.task);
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
    const receivedAt = new Date().toISOString();
    await run(() => startOwnTask({ title: typedTitle, location: place.trim(), priority, receivedAt, isOwn: true }));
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
