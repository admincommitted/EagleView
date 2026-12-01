import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Trash2, Users } from 'lucide-react';
import { askConfirm } from '../components/common/askConfirm';
import { Button, FieldGrid } from '@/components/ui';
import { MasterPage } from '@/components/MDMForms/masterKit/MasterPage';
import { purchaseApi } from './PurchaseParts/purchaseApi';
import { FormField } from './PurchaseParts/FormFields';
import PageHeader from './PurchaseParts/PageHeader';
import { BLANK_VENDOR, serverError, VENDOR_FIELDS, vendorForm } from './PurchaseParts/vendorFields';

const SEARCHED_KEYS = ['vendorName', 'gstNumber', 'contactEmail', 'phone', 'address'];

function vendorColumns({ onEdit, onDelete }) {
  return [
    { key: 'srNo', header: 'Sr No', align: 'right', width: 46, cell: (vendor, index) => index + 1 },
    { key: 'vendorName', header: 'Vendor Name', cell: (vendor) => <b>{vendor.vendorName}</b> },
    { key: 'gstNumber', header: 'GST', cell: (vendor) => vendor.gstNumber || '-' },
    { key: 'contactEmail', header: 'Email', className: 'tw:normal-case', cell: (vendor) => (vendor.contactEmail ? String(vendor.contactEmail).toLowerCase() : '-') },
    { key: 'phone', header: 'Phone', cell: (vendor) => vendor.phone || '-' },
    { key: 'address', header: 'Address', className: 'tw:whitespace-normal', cell: (vendor) => vendor.address || '-' },
    {
      // a click on the row also opens it for editing, so these buttons stop the click there
      key: 'actions', header: 'Actions', align: 'center', className: 'tw:whitespace-nowrap',
      cell: (vendor) => (
        <span className="tw:inline-flex tw:flex-nowrap tw:gap-1">
          <Button size="sm" title={`Edit ${vendor.vendorName}`} onClick={(event) => { event.stopPropagation(); onEdit(vendor); }}><Pencil /> Edit</Button>
          <Button size="sm" variant="destructive" title={`Delete ${vendor.vendorName}`} onClick={(event) => { event.stopPropagation(); onDelete(vendor); }}><Trash2 /> Delete</Button>
        </span>
      ),
    },
  ];
}

export default function VendorMaster() {
  const [vendors, setVendors] = useState([]);
  const [formData, setFormData] = useState(BLANK_VENDOR);
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [searchText, setSearchText] = useState('');
  const nameBox = useRef(null);

  const loadVendors = async () => {
    try {
      const list = await purchaseApi.vendors();
      setVendors(Array.isArray(list) ? list : []);
    } catch (error) {
      toast.error(serverError(error, 'The vendor list could not be read'));
    }
  };
  useEffect(() => { loadVendors(); }, []);

  const changeField = (name, value) => setFormData((current) => ({ ...current, [name]: value }));
  const clearForm = () => { setFormData(BLANK_VENDOR); setEditId(null); nameBox.current?.focus(); };

  const saveVendor = async () => {
    if (!formData.vendorName.trim()) { toast.error('Vendor name is required'); return; }
    setSaving(true);
    try {
      if (editId) await purchaseApi.updateVendor(editId, formData);
      else await purchaseApi.addVendor(formData);
      toast.success(editId ? 'Vendor updated' : 'Vendor added');
      clearForm();
      loadVendors();
    } catch (error) {
      toast.error(serverError(error, editId ? 'The vendor could not be updated' : 'The vendor could not be added'));
    }
    setSaving(false);
  };

  const startEdit = (vendor) => {
    setEditId(vendor.id);
    setFormData(vendorForm(vendor));
    nameBox.current?.focus();
  };

  const deleteVendor = async (vendor) => {
    const confirmed = await askConfirm({
      title: 'Delete vendor',
      message: `Delete ${vendor.vendorName} from the vendor master?`,
      note: 'This cannot be undone. A vendor used in a purchase order is not deleted.',
      okLabel: 'Delete',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await purchaseApi.deleteVendor(vendor.id);
      toast.success('Vendor deleted');
      if (editId === vendor.id) clearForm();
      loadVendors();
    } catch (error) {
      toast.error(serverError(error, 'The vendor could not be deleted'), { duration: 6000 });
    }
  };

  const shownVendors = useMemo(() => {
    const query = searchText.trim().toUpperCase();
    const sorted = [...vendors].sort((first, second) => String(first.vendorName || '').localeCompare(String(second.vendorName || '')));
    if (!query) return sorted;
    return sorted.filter((vendor) => SEARCHED_KEYS.some((key) => String(vendor[key] || '').toUpperCase().includes(query)));
  }, [vendors, searchText]);

  // the standard master layout (vendor list on the left, form + grid on the right) works on this screen's own state
  const master = {
    recordKey: 'id',
    selectedKey: editId,
    filtered: shownVendors,
    search: searchText,
    setSearch: setSearchText,
    editRecord: startEdit,
    saving,
    save: saveVendor,
    clearForm,
  };

  return (
    // master-screens: at most 4 boxes per line beside the record list, like the Masters menu
    <div className="master-screens tw:flex tw:flex-col tw:gap-3 tw:px-3 tw:py-1.5">
      <PageHeader icon={Users} title="Vendor Master" subtitle="Suppliers and vendors for purchase orders" />

      <MasterPage
        master={master}
        list={{
          title: 'Vendors',
          icon: Users,
          searchPlaceholder: 'Search name, GST, phone...',
          primaryText: (vendor) => vendor.vendorName,
          secondaryText: (vendor) => vendor.gstNumber || vendor.phone || '',
        }}
        formTitle={editId ? 'Edit vendor' : 'Add new vendor'}
        icon={Users}
        saveLabel={saving ? 'Saving...' : editId ? 'Update vendor' : 'Save vendor'}
        columns={vendorColumns({ onEdit: startEdit, onDelete: deleteVendor })}
        emptyText={vendors.length ? 'No vendor matches the search.' : 'No vendor yet - add one above.'}
      >
        <FieldGrid>
          {VENDOR_FIELDS.map((field) => (
            <FormField key={field.name} field={field} value={formData[field.name]} onChange={changeField}
              inputRef={field.name === 'vendorName' ? nameBox : undefined} />
          ))}
        </FieldGrid>
      </MasterPage>
    </div>
  );
}
