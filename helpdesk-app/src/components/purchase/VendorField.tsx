import { useState } from 'react';
import { router } from 'expo-router';
import { Building2, Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { PickerField } from '@/components/common/PickerField';
import { PickerSheet } from '@/components/common/PickerSheet';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { vendorLine, vendorMatches } from '@/lib/vendorText';
import { useHelpdeskStore } from '@/store/helpdeskStore';
import type { Vendor } from '@/types/purchase';

interface VendorFieldProps {
  vendor: Vendor | null | undefined;
  vendors: Vendor[] | null;
  /** why the list could not be loaded */
  loadError: string;
  error?: string;
  onChange: (vendorId: number) => void;
}

/** Chooses the vendor of a PO, or opens the form for a new one. */
export function VendorField({ vendor, vendors, loadError, error, onChange }: VendorFieldProps) {
  const mayAdd = useHelpdeskStore((state) => state.purchase.orders.add);
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');

  const open = () => {
    setSearch('');
    setIsOpen(true);
  };
  const choose = (chosen: Vendor) => {
    onChange(chosen.id);
    setIsOpen(false);
  };

  return (
    <View className="flex-row items-start gap-2">
      <View className="flex-1">
        <PickerField
          label="Vendor"
          text={vendor?.vendorName ?? ''}
          placeholder="Choose the vendor"
          error={error}
          onOpen={open}
        />
      </View>
      {mayAdd && (
        // level with the box beside it, below its label
        <Button icon={Plus} variant="secondary" className="mt-5 px-3" onPress={() => router.push('/vendors/form')}>
          <Text>New</Text>
        </Button>
      )}
      {isOpen && (
        <PickerSheet
          title="Choose the vendor"
          icon={Building2}
          searchPlaceholder="Name, GST number or phone"
          search={search}
          onSearch={setSearch}
          items={(vendors ?? []).filter((one) => vendorMatches(one, search))}
          textOf={(one) => ({ name: one.vendorName ?? '', detail: vendorLine(one) })}
          emptyText={search.trim() ? 'No vendor matches' : 'No vendor yet'}
          error={vendors ? '' : loadError}
          isLoading={!vendors && !loadError}
          onChoose={choose}
          onClose={() => setIsOpen(false)}
        />
      )}
    </View>
  );
}
