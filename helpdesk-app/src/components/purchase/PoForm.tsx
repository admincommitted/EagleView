import { Send } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { ChoiceField } from '@/components/common/ChoiceField';
import { FilesField } from '@/components/common/FilesField';
import { FormField } from '@/components/common/FormField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { SelectField } from '@/components/common/SelectField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { PO_PRIORITY_OPTIONS } from '@/constants/purchase';
import { usePoForm } from '@/hooks/usePoForm';
import type { PurchaseOrder } from '@/types/purchase';
import { PoItemsField } from './PoItemsField';
import { VendorField } from './VendorField';

/** A new purchase order, or the one given to change. Saving sends the approval request. */
export function PoForm({ order }: { order?: PurchaseOrder }) {
  const control = usePoForm(order);
  const { form, change, errors } = control;

  return (
    <FormPage>
      <ScreenHeader title={order ? `Edit ${order.poNumber}` : 'New Purchase Order'} showBack />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <VendorField
          vendor={control.vendor}
          vendors={control.vendorList.data}
          loadError={control.vendorList.error}
          error={errors.vendorId}
          onChange={(vendorId) => change({ vendorId })}
        />
        <View className="flex-row gap-2">
          <View className="flex-1">
            <SelectField
              label="Branch"
              placeholder="Choose the branch"
              options={control.branchOptions}
              value={control.branch}
              onChange={(branch) => change({ branch })}
            />
          </View>
          <View className="flex-1">
            <SelectField
              label="Category"
              placeholder="Choose the category"
              options={control.categoryOptions}
              value={form.category}
              onChange={(category) => change({ category })}
            />
          </View>
        </View>
        <ChoiceField
          label="Priority"
          options={PO_PRIORITY_OPTIONS}
          value={form.priority}
          onChange={(priority) => change({ priority })}
        />
        <PoItemsField control={control} />
        <FormField label="Remarks" error={errors.justification}>
          <Textarea
            accessibilityLabel="Remarks"
            placeholder="Why it is needed"
            value={form.justification}
            onChangeText={(justification) => change({ justification })}
          />
        </FormField>
        <FilesField
          label={order?.quoteFilePath ? 'New quotation (replaces the present one)' : 'Quotation (optional)'}
          picker={control.picker}
        />
        {order && (
          <Text className="text-xs text-muted-foreground">
            Saving sends a new approval request; the links in the earlier e-mail stop working.
          </Text>
        )}
      </ScrollView>
      <FormFooter>
        <Button icon={Send} isLoading={control.isSending} onPress={control.send}>
          <Text>{order ? 'Save & send for approval' : 'Send for approval'}</Text>
        </Button>
      </FormFooter>
    </FormPage>
  );
}
