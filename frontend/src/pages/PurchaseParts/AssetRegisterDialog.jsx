// Add or change an asset in the register: its category (and that category's boxes), brand / model / serial,
// where it is, own or rented, value, warranty.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/services/axiosInstance';
import { Button, DateInput, Field, Input, Modal, SelectBox, Textarea } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import { BranchInput } from './AssetMoreDialogs';
import { DetailFields } from './DetailFields';

const OWNERSHIP_OPTIONS = [{ value: 'OWN', label: 'Own' }, { value: 'RENT', label: 'Rent' }, { value: 'LEASE', label: 'Lease' }];
const numberOnly = (value) => value.replace(/[^\d.]/g, '');
const parsed = (value, fallback) => {
  if (value && typeof value === 'object') return value;
  try { return JSON.parse(value || 'null') || fallback; } catch { return fallback; }
};

/** The category list, read once per screen. */
export function useAssetCategories(refreshKey) {
  const [categories, setCategories] = useState([]);
  useEffect(() => { purchaseApi.assetCategories().then(setCategories).catch(() => {}); }, [refreshKey]);
  return categories;
}

function Text({ label, value, onChange, placeholder }) {
  return (
    <Field label={label} layout="col">
      <Input data-allow-text="" placeholder={placeholder} value={value || ''} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

export default function AssetRegisterDialog({ asset, categories, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    categoryId: asset?.categoryId ? String(asset.categoryId) : '', assetName: '', brand: '', model: '', serialNo: '', branch: '', location: '',
    purchaseValue: '', inwardDate: '', vendorName: '', billNo: '', warrantyExpiryDate: '', ownership: 'OWN', rentVendor: '', rentAmount: '', rentTill: '',
    quantity: 1, description: '', assetTag: '',
    ...(asset ? Object.fromEntries(Object.entries(asset).map(([key, value]) => [key, value ?? ''])) : {}),
    details: parsed(asset?.details, {}),
  }));
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const category = categories.find((entry) => String(entry.id) === String(form.categoryId));
  const options = categories.filter((entry) => entry.isActive || String(entry.id) === String(form.categoryId))
    .map((entry) => ({ value: String(entry.id), label: `${entry.name} (${entry.code})` }));

  const save = async () => {
    if (!form.categoryId) { toast.error('Pick the category'); return; }
    if (!String(form.assetName).trim()) { toast.error('Enter the asset name'); return; }
    setSaving(true);
    try {
      const saved = asset ? await purchaseApi.updateRegisteredAsset(asset.id, form) : await purchaseApi.registerAsset(form);
      toast.success(`${saved.assetTag || 'Asset'} saved`);
      onSaved(saved);
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
      setSaving(false);
    }
  };

  return (
    <Modal open title={asset ? `Edit ${asset.assetTag || ''} ${asset.assetName}` : 'Add Asset to the Register'} width={820} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save'}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <div className="tw:grid tw:grid-cols-2 tw:gap-3 tw:md:grid-cols-3">
          <Field label="Category *" layout="col"><SelectBox options={options} value={form.categoryId} onValueChange={(value) => set('categoryId')(value || '')} placeholder="Pick the category" /></Field>
          <Text label="Asset Name *" value={form.assetName} onChange={set('assetName')} placeholder="DELL LATITUDE 3420, SWIFT DZIRE ..." />
          {!asset && <Text label="Asset Code (optional)" value={form.assetTag} onChange={set('assetTag')} placeholder={category ? `next ${category.code}-xxxx` : 'auto'} />}
          <Text label="Brand" value={form.brand} onChange={set('brand')} />
          <Text label="Model" value={form.model} onChange={set('model')} />
          <Text label="Serial No." value={form.serialNo} onChange={set('serialNo')} />
          <Field label="Branch" layout="col"><BranchInput value={form.branch} onValueChange={set('branch')} /></Field>
          <Text label="Location (floor / room)" value={form.location} onChange={set('location')} />
          {category && category.trackBy === 'COUNT' && (
            <Field label="Quantity" layout="col"><Input inputMode="numeric" value={String(form.quantity || '')} onChange={(event) => set('quantity')(event.target.value.replace(/\D/g, ''))} /></Field>
          )}
        </div>

        {category && category.fields.length > 0 && (
          <div className="tw:rounded-md tw:border tw:border-border tw:p-2.5">
            <div className="tw:mb-2 tw:text-entry tw:font-bold">{category.name} details</div>
            <DetailFields fields={category.fields} values={form.details} onChange={set('details')} />
          </div>
        )}

        <div className="tw:grid tw:grid-cols-2 tw:gap-3 tw:md:grid-cols-3">
          <Field label="Value (Rs)" layout="col"><Input inputMode="decimal" value={String(form.purchaseValue || '')} onChange={(event) => set('purchaseValue')(numberOnly(event.target.value))} /></Field>
          <Field label="Purchase / Inward Date" layout="col"><DateInput value={form.inwardDate} onValueChange={set('inwardDate')} /></Field>
          <Field label="Warranty Till" layout="col"><DateInput value={form.warrantyExpiryDate} onValueChange={set('warrantyExpiryDate')} /></Field>
          <Text label="Vendor" value={form.vendorName} onChange={set('vendorName')} />
          <Text label="Bill No." value={form.billNo} onChange={set('billNo')} />
          <Field label="Own / Rent / Lease" layout="col"><SelectBox options={OWNERSHIP_OPTIONS} value={form.ownership || 'OWN'} onValueChange={(value) => set('ownership')(value || 'OWN')} /></Field>
          {form.ownership && form.ownership !== 'OWN' && (
            <>
              <Text label={form.ownership === 'LEASE' ? 'Lease From' : 'Rented From'} value={form.rentVendor} onChange={set('rentVendor')} />
              <Field label="Rent per Month (Rs)" layout="col"><Input inputMode="decimal" value={String(form.rentAmount || '')} onChange={(event) => set('rentAmount')(numberOnly(event.target.value))} /></Field>
              <Field label="Agreement Till" layout="col"><DateInput value={form.rentTill} onValueChange={set('rentTill')} /></Field>
            </>
          )}
        </div>
        <Field label="Description / Remarks" layout="col">
          <Textarea rows={2} data-allow-text="" value={form.description || ''} onChange={(event) => set('description')(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
