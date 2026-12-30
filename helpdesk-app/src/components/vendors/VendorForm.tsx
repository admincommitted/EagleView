import { useState } from 'react';
import { Save, Trash2 } from 'lucide-react-native';
import { ScrollView } from 'react-native';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { FormField } from '@/components/common/FormField';
import { FormFooter } from '@/components/common/FormFooter';
import { FormPage } from '@/components/common/FormPage';
import { HeaderButton, ScreenHeader } from '@/components/common/ScreenHeader';
import { TextField } from '@/components/common/TextField';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { useVendorForm } from '@/hooks/useVendorForm';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { Vendor } from '@/types/purchase';

export function VendorForm({ vendor }: { vendor?: Vendor }) {
  const rights = useHelpdeskStore((state) => state.purchase.vendors);
  const { draft, change, errors, busyWith, save, remove } = useVendorForm(vendor);
  const [isAsking, setIsAsking] = useState(false);
  // who may only delete sees the values, but no save button
  const maySave = !vendor || rights.edit;

  const confirmDelete = async () => {
    await remove();
    // closed after a failure too: the message shows on the page, behind the dialog
    setIsAsking(false);
  };

  return (
    <FormPage>
      <ScreenHeader
        title={vendor ? 'Edit Vendor' : 'New Vendor'}
        showBack
        right={
          vendor &&
          rights.remove && <HeaderButton icon={Trash2} label="Delete vendor" onPress={() => setIsAsking(true)} />
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 12 }}>
        <TextField
          label="Vendor name"
          placeholder="Name of the supplier"
          maxLength={120}
          autoCapitalize="characters"
          value={draft.vendorName}
          error={errors.vendorName}
          onChangeText={(text) => change('vendorName', text)}
        />
        <TextField
          label="GST number (optional)"
          placeholder="15 characters"
          maxLength={15}
          autoCapitalize="characters"
          autoCorrect={false}
          value={draft.gstNumber}
          error={errors.gstNumber}
          onChangeText={(text) => change('gstNumber', text)}
        />
        <TextField
          label="Phone (optional)"
          placeholder="Phone or mobile number"
          maxLength={30}
          keyboardType="phone-pad"
          value={draft.phone}
          onChangeText={(text) => change('phone', text)}
        />
        <TextField
          label="E-mail (optional)"
          placeholder="name@company.com"
          maxLength={120}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={draft.contactEmail}
          onChangeText={(text) => change('contactEmail', text)}
        />
        <FormField label="Address (optional)">
          <Textarea
            accessibilityLabel="Address"
            maxLength={400}
            autoCapitalize="characters"
            value={draft.address}
            onChangeText={(text) => change('address', text)}
          />
        </FormField>
      </ScrollView>
      {maySave && (
        <FormFooter>
          <Button icon={Save} isLoading={busyWith === 'save'} disabled={busyWith !== null} onPress={save}>
            <Text>{vendor ? 'Update vendor' : 'Save vendor'}</Text>
          </Button>
        </FormFooter>
      )}
      {vendor && (
        <ConfirmDialog
          isOpen={isAsking}
          title={`Delete ${vendor.vendorName}?`}
          text="This cannot be undone. A vendor used in a purchase order is not deleted."
          confirmLabel="Delete"
          confirmIcon={Trash2}
          isBusy={busyWith === 'remove'}
          onConfirm={confirmDelete}
          onCancel={() => setIsAsking(false)}
        />
      )}
    </FormPage>
  );
}
