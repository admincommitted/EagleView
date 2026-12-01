import { Building2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge, Field, FieldGrid, Input } from '@/components/ui';
import { MasterPage } from './masterKit/MasterPage';
import { activeColumn, masterActionsColumn } from './masterKit/masterColumns';
import { useMasterRecords } from './masterKit/useMasterRecords';
import { useActiveFlagRows } from './activeFlagRows';

const EMPTY_WAREHOUSE = { id: '', warehouseCode: '', warehouseName: '', linkedPortCode: '', address: '', capacity: '', city: '', state: '', country: 'IN', phone: '', contactPerson: '' };
const LIST_PARAMS = { all: 1 };
const SEARCH_FIELDS = ['warehouseName', 'warehouseCode'];

// the address is one long line, so it takes two cells
const FIELDS = [
  { key: 'warehouseCode', label: 'Customs Warehouse Code', placeholder: '8-digit code', maxLength: 8 },
  { key: 'warehouseName', label: 'Warehouse Name', placeholder: 'Full registered name' },
  { key: 'linkedPortCode', label: 'Linked Port Code', placeholder: 'e.g. INNSA1', maxLength: 6 },
  { key: 'address', label: 'Address', placeholder: 'Complete address of the warehouse', span: 2 },
  { key: 'city', label: 'City', placeholder: 'City' },
  { key: 'state', label: 'State', placeholder: 'State' },
  { key: 'country', label: 'Country', placeholder: 'IN', maxLength: 2, fallback: 'IN' },
  { key: 'capacity', label: 'Capacity (SQ.FT / CBM)', placeholder: 'e.g. 5000 SQ.FT' },
  { key: 'phone', label: 'Phone', placeholder: 'Phone / Mobile', keepCase: true },
  { key: 'contactPerson', label: 'Contact Person', placeholder: 'Contact name' },
];

const validateWarehouse = (warehouse) => (!warehouse.warehouseCode || !warehouse.warehouseName || !warehouse.linkedPortCode
  ? 'Please fill all required fields (Code, Name, Linked Port).'
  : '');

const LIST = {
  title: 'Search',
  searchPlaceholder: 'SEARCH...',
  primaryText: (warehouse) => warehouse.warehouseName,
  secondaryText: (warehouse) => warehouse.warehouseCode,
};

export default function WarehouseMasterForm() {
  const records = useActiveFlagRows(useMasterRecords({
    resource: 'warehouses',
    emptyRecord: EMPTY_WAREHOUSE,
    listParams: LIST_PARAMS,
    searchFields: SEARCH_FIELDS,
    validate: validateWarehouse,
    describe: (warehouse) => `warehouse ${warehouse.warehouseCode || ''} ${warehouse.warehouseName || ''}`,
  }));
  const { form, setField } = records;

  const save = async () => {
    const wasEdit = Boolean(form.id);
    if (await records.save()) toast.success(wasEdit ? 'Warehouse updated successfully!' : 'New Warehouse added successfully!');
  };
  const master = { ...records, save };

  const columns = [
    { key: 'warehouseCode', header: 'Warehouse Code', cell: (warehouse) => <Badge variant="warning">{warehouse.warehouseCode}</Badge> },
    { key: 'warehouseName', header: 'Warehouse Name', className: 'tw:font-medium' },
    { key: 'linkedPortCode', header: 'Linked Port', align: 'center', cell: (warehouse) => <Badge variant="info">{warehouse.linkedPortCode}</Badge> },
    { key: 'address', header: 'Address', className: 'tw:whitespace-normal', cell: (warehouse) => warehouse.address || '-' },
    activeColumn,
    masterActionsColumn({ onEdit: records.editRecord, onSwitch: records.switchActive }),
  ];

  return (
    <MasterPage master={master} list={LIST} icon={Building2} formTitle="Add Customs Warehouse" columns={columns}>
      <FieldGrid>
        {FIELDS.map((field) => (
          <Field key={field.key} label={field.label} span={field.span}>
            <Input placeholder={field.placeholder} maxLength={field.maxLength} data-allow-text="" className={field.keepCase ? undefined : 'tw:uppercase'}
              value={form[field.key] || field.fallback || ''}
              onChange={(event) => setField(field.key)(field.keepCase ? event.target.value : event.target.value.toUpperCase())} />
          </Field>
        ))}
      </FieldGrid>
    </MasterPage>
  );
}
