import { useLocalSearchParams } from 'expo-router';
import { Building2 } from 'lucide-react-native';
import { View } from 'react-native';
import { EmptyPage } from '@/components/common/EmptyPage';
import { LoadError } from '@/components/common/LoadError';
import { ScreenHeader } from '@/components/common/ScreenHeader';
import { FormSkeleton } from '@/components/common/FormSkeleton';
import { VendorForm } from '@/components/vendors/VendorForm';
import { useLoadOnFocus } from '@/hooks/useLoadOnFocus';
import { purchaseApi } from '@/services/purchaseApi';

/** A new vendor, or with ?id= the one to edit. */
export default function VendorFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id ? <EditVendor id={Number(id)} /> : <VendorForm />;
}

/** The server has no call for a single vendor, so it is looked up in the list. */
function EditVendor({ id }: { id: number }) {
  const { data: vendors, error, refresh } = useLoadOnFocus(purchaseApi.vendors);
  const vendor = vendors?.find((one) => one.id === id);

  if (vendor) return <VendorForm vendor={vendor} />;
  if (vendors) return <EmptyPage title="Vendor" icon={Building2} text="This vendor was not found." showBack />;
  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Edit Vendor" showBack />
      {error ? <LoadError error={error} onRetry={refresh} /> : <FormSkeleton label="Opening the vendor" />}
    </View>
  );
}
