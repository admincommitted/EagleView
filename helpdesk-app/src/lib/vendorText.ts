import type { Vendor, VendorDraft } from '@/types/purchase';

export const NEW_VENDOR: VendorDraft = { vendorName: '', gstNumber: '', contactEmail: '', phone: '', address: '' };

export const vendorDraftOf = (vendor: Vendor): VendorDraft => ({
  vendorName: vendor.vendorName ?? '',
  gstNumber: vendor.gstNumber ?? '',
  contactEmail: vendor.contactEmail ?? '',
  phone: vendor.phone ?? '',
  address: vendor.address ?? '',
});

/** GST number and phone in one line. */
export const vendorLine = (vendor: Vendor) => [vendor.gstNumber, vendor.phone].filter(Boolean).join('  |  ');

export const vendorMatches = (vendor: Vendor, search: string) =>
  Object.values(vendorDraftOf(vendor)).join('\n').toLowerCase().includes(search.trim().toLowerCase());

// the same rule as the server's
const GST_NUMBER = /^\d{2}[A-Z0-9]{13}$/;

export type VendorErrors = Partial<Record<keyof VendorDraft, string>>;

export function vendorErrorsOf(vendor: VendorDraft): VendorErrors {
  const errors: VendorErrors = {};
  if (!vendor.vendorName.trim()) errors.vendorName = 'Enter the name of the vendor';
  if (vendor.gstNumber && !GST_NUMBER.test(vendor.gstNumber)) {
    errors.gstNumber = 'It has 15 characters: 2 digits, then 13 letters or digits';
  }
  return errors;
}
