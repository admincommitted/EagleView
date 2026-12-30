import { useState } from 'react';
import { router } from 'expo-router';
import { Save, Send } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useSend } from '@/hooks/useSend';
import { consumableApi } from '@/services/consumableApi';
import type { LowStockMail } from '@/types/consumable';

/** Who gets the list of what is low, every morning or at once. */
export function LowStockMailForm({ settings }: { settings: LowStockMail }) {
  const [draft, setDraft] = useState(settings);
  const [error, setError] = useState<string>();
  const [isAsking, setIsAsking] = useState(false);
  const { busyWith, send } = useSend<'save' | 'mail'>();

  const change = (changes: Partial<LowStockMail>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setError(undefined);
  };

  const save = async () => {
    if (draft.enabled && !draft.to.trim()) {
      setError('Enter at least one address');
      return;
    }
    const isSaved = await send('save', async () => {
      await consumableApi.saveLowStockMail(draft);
      return 'Low stock mail saved';
    });
    if (isSaved) router.back();
  };

  const askToSend = () => {
    if (draft.to.trim()) setIsAsking(true);
    else setError('Enter at least one address');
  };

  const sendNow = async () => {
    await send('mail', async () => {
      await consumableApi.saveLowStockMail(draft);
      const { sent, to } = await consumableApi.sendLowStockMail();
      return sent ? `Mail about ${sent} low item${sent === 1 ? '' : 's'} sent to ${to}` : 'Nothing is low right now';
    });
    setIsAsking(false);
  };

  return (
    <FormPage>
      <ScreenHeader title="Low Stock Mail" showBack />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <SwitchRow
          label="Every morning at 9:25"
          hint="Every item at or under its minimum level at any branch"
          checked={draft.enabled}
          onChange={(enabled) => change({ enabled })}
        />
        <TextField
          label="Send to"
          placeholder="E-mail addresses, with commas between"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={draft.to}
          error={error}
          onChangeText={(to) => change({ to })}
        />
      </ScrollView>
      <FormFooter>
        <View className="flex-row gap-2">
          <Button icon={Send} variant="outline" className="flex-1" disabled={busyWith !== null} onPress={askToSend}>
            <Text>Send now</Text>
          </Button>
          <Button
            icon={Save}
            className="flex-1"
            isLoading={busyWith === 'save'}
            disabled={busyWith !== null}
            onPress={save}
          >
            <Text>Save</Text>
          </Button>
        </View>
      </FormFooter>
      <ConfirmDialog
        isOpen={isAsking}
        title="Send the mail now?"
        text={`The settings are saved, and what is low now is mailed to ${draft.to.trim()}.`}
        confirmLabel="Send"
        confirmIcon={Send}
        confirmVariant="default"
        isBusy={busyWith === 'mail'}
        onConfirm={sendNow}
        onCancel={() => setIsAsking(false)}
      />
    </FormPage>
  );
}
