import { useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { ChoiceField } from '@/components/common/ChoiceField';
import { FilesField } from '@/components/common/FilesField';
import { FormField } from '@/components/common/FormField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SelectField } from '@/components/common/SelectField';
import { TextField } from '@/components/common/TextField';
import { AssetField } from '@/components/tickets/AssetField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { CATEGORY_TYPES } from '@/constants/categories';
import { PRIORITY_OPTIONS } from '@/constants/tickets';
import { useNewTicket } from '@/hooks/useNewTicket';

const SUBJECT_MAX = 200;

export default function NewTicketScreen() {
  const { assetId, assetTag, assetName } = useLocalSearchParams<{
    assetId?: string;
    assetTag?: string;
    assetName?: string;
  }>();
  const presetAsset = assetId
    ? { id: Number(assetId), tag: assetTag ?? '', name: assetName ?? '', assignedTo: '' }
    : null;
  const { form, change, changeType, errors, categoryOptions, branchOptions, picker, isSending, send } =
    useNewTicket(presetAsset);

  return (
    <FormPage>
      <ScreenHeader title="New Ticket" showBack />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <ChoiceField label="For" options={CATEGORY_TYPES} value={form.type} onChange={changeType} />
        <SelectField
          // a new type starts with an empty choice
          key={form.type}
          label="Category"
          placeholder="Choose the category"
          options={categoryOptions}
          value={form.categoryId}
          error={errors.categoryId}
          onChange={(categoryId) => change({ categoryId })}
        />
        <ChoiceField
          label="Priority"
          options={PRIORITY_OPTIONS}
          value={form.priority}
          onChange={(priority) => change({ priority })}
        />
        <TextField
          label="Problem in one line"
          placeholder="Printer not printing, AC not cooling ..."
          maxLength={SUBJECT_MAX}
          autoCapitalize="characters"
          value={form.subject}
          error={errors.subject}
          onChangeText={(subject) => change({ subject })}
        />
        <FormField label="Details (optional)">
          <Textarea
            accessibilityLabel="Details"
            placeholder="What happens, since when, what you already tried"
            autoCapitalize="characters"
            value={form.description}
            onChangeText={(description) => change({ description })}
          />
        </FormField>
        <FilesField label="Photo or PDF (optional)" picker={picker} />
        <AssetField asset={form.asset} onChange={(asset) => change({ asset })} />
        <SelectField
          label="Branch"
          placeholder="Choose the branch"
          options={branchOptions}
          value={form.branch}
          onChange={(branch) => change({ branch })}
        />
      </ScrollView>
      <FormFooter>
        <Button icon={Send} isLoading={isSending} onPress={send}>
          <Text>Raise ticket</Text>
        </Button>
      </FormFooter>
    </FormPage>
  );
}
