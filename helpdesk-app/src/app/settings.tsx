import { Save } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { FormPage } from '@/components/common/FormPage';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SelectField } from '@/components/common/SelectField';
import { SwitchRow } from '@/components/common/SwitchRow';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { PRIORITY_TEXT, type TicketPriority } from '@/constants/tickets';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useDeskSettings } from '@/hooks/useDeskSettings';

const PRIORITIES: TicketPriority[] = ['URGENT', 'NORMAL', 'LOW'];

export default function SettingsScreen() {
  const bottomInset = useBottomInset();
  const { settings, hours, changeHours, saveHours, closeOptions, setAutoClose, setMail, setWhatsapp, busyWith } =
    useDeskSettings();
  if (!settings) return null;
  const isBusy = busyWith !== null;

  return (
    <FormPage>
      <ScreenHeader title="Settings" showBack />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: bottomInset + 12 }}
      >
        <Card className="gap-2.5 px-3">
          <View>
            <Text className="text-[15px] font-semibold">Hours to resolve</Text>
            <Text className="text-xs text-muted-foreground">
              A ticket open longer is late, and its people are told once a day. 0 = no alert.
            </Text>
          </View>
          <View className="flex-row gap-2">
            {PRIORITIES.map((priority) => (
              <View key={priority} className="flex-1">
                <TextField
                  label={PRIORITY_TEXT[priority]}
                  keyboardType="number-pad"
                  value={hours[priority]}
                  editable={!isBusy}
                  onChangeText={(text) => changeHours(priority, text)}
                />
              </View>
            ))}
          </View>
          <Button icon={Save} isLoading={busyWith === 'hours'} disabled={isBusy} onPress={saveHours}>
            <Text>Save hours</Text>
          </Button>
        </Card>
        <Card className="gap-2.5 px-3">
          <View>
            <Text className="text-[15px] font-semibold">Resolved ticket nobody answers</Text>
            <Text className="text-xs text-muted-foreground">
              The owner is told when it closes and can still open it again.
            </Text>
          </View>
          <SelectField
            placeholder="Choose the days"
            options={closeOptions}
            value={String(settings.autoCloseDays)}
            onChange={setAutoClose}
            disabled={isBusy}
          />
        </Card>
        <Card className="gap-3 px-3">
          <Text className="text-[15px] font-semibold">Besides the bell, tell people by</Text>
          <SwitchRow label="E-mail" checked={settings.mailOn} onChange={setMail} disabled={isBusy} />
          <SwitchRow
            label="WhatsApp"
            hint="From the company WhatsApp, to each user's mobile number"
            checked={settings.whatsappOn}
            onChange={setWhatsapp}
            disabled={isBusy}
          />
        </Card>
      </ScrollView>
    </FormPage>
  );
}
