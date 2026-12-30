import { useState } from 'react';
import { router } from 'expo-router';
import { NEW_VENDOR, vendorDraftOf, vendorErrorsOf, type VendorErrors } from '@/lib/vendorText';
import { purchaseApi } from '@/services/purchaseApi';
import type { Vendor, VendorDraft } from '@/types/purchase';
import { useSend } from './useSend';

/** Adds a vendor, or edits the one given. */
export function useVendorForm(vendor?: Vendor) {
  const [draft, setDraft] = useState<VendorDraft>(() => (vendor ? vendorDraftOf(vendor) : NEW_VENDOR));
  const [errors, setErrors] = useState<VendorErrors>({});
  const { busyWith, send } = useSend<'save' | 'remove'>();

  const change = (field: keyof VendorDraft, text: string) => {
    const value = field === 'gstNumber' ? text.toUpperCase().replace(/[^A-Z0-9]/g, '') : text;
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const save = async () => {
    const found = vendorErrorsOf(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const isSaved = await send('save', async () => {
      await purchaseApi.saveVendor(draft, vendor?.id);
      return vendor ? 'Vendor updated' : 'Vendor added';
    });
    if (isSaved) router.back();
  };

  const remove = async () => {
    if (!vendor) return;
    const isDeleted = await send('remove', async () => {
      await purchaseApi.deleteVendor(vendor.id);
      return 'Vendor deleted';
    });
    if (isDeleted) router.back();
  };

  return { draft, change, errors, busyWith, save, remove };
}
