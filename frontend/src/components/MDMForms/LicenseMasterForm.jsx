import { AlertTriangle, FileBadge, Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, Button, DataTable, Input, NumberInput, SelectBox } from '@/components/ui';
import { MasterPage } from './masterKit/MasterPage';
import { activeColumn, masterActionsColumn } from './masterKit/masterColumns';
import { useMasterRecords } from './masterKit/useMasterRecords';
import { CheckField, DateField, NumberField, SelectField, TextField } from './masterKit/masterFields';
import { ALL_ROWS, toDashDate } from './CustomsMasterParts/scheduleConfig';

// The Licence master, laid out as iCAFFE's: the licence (importer, IEC, licence no / date, file / regn no / date,
// scheme code, type, validity, CIF), its export items (Sr No E) and the import items (Sr No C) under each export item.
// The Export screen's Scheme > License tab works out an item's import Qty from them: import qty / export qty x the
// shipment's export qty.

const EMPTY_LICENSE = {
  id: '', licenseNumber: '', licenseDate: '', partyName: '', iecNo: '', regNo: '', regDate: '', schemeCode: '', licenseType: 'DEEC',
  validUpTo: '', totalCif: '', cifCurrency: 'INR', isActive: true, exportItems: [], importItems: [],
  uniqueRefNo: '', portCode: '', baseOn: 'Q', dutyTotal: '', addlDutyExemption: '', notificationNo: '', notificationSrNo: '',
};
// iCAFFE's Licence Master (Import): a licence is debited by quantity, or - a duty credit scrip - by the duty it allows
const BASE_ON = [{ value: 'Q', label: 'Base On Quantity' }, { value: 'D', label: 'Base On Duty' }];
const ADDL_DUTY_EXEMPTION = [{ value: 'Y', label: 'Y - Yes' }, { value: 'N', label: 'N - No' }, { value: 'E', label: 'E' }];
const PORT_CODE = /^[A-Z]{2}[A-Z0-9]{3,4}$/;
const SEARCH_FIELDS = ['licenseNumber', 'partyName', 'regNo', 'iecNo'];
// SEZ: iCAFFE keeps SEZ licences in a master of their own with the same boxes; here they are one more type
const LICENSE_TYPES = ['DEEC', 'EPCG', 'DFIA', 'ADVANCE AUTHORISATION', 'STPI', 'EOU', 'SEZ'];
const ITEM_TYPES = [{ value: 'IMP', label: 'IMP - Imported' }, { value: 'IND', label: 'IND - Indigenous' }];

const text = (value) => String(value ?? '').trim();
const number = (value) => {
  const parsed = parseFloat(text(value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
let keySequence = 0;
const newKey = () => 'k' + Date.now().toString(36) + (keySequence++).toString(36);

// iCAFFE asks for these before it saves a licence (its items are checked by the server, in iCAFFE's words)
const validateLicense = (license) => {
  if (!text(license.partyName)) return 'Please Enter Importer Name..!!';
  if (!text(license.iecNo)) return 'Please Enter IEC No..!!';
  if (!/^[A-Za-z0-9]{10}$/.test(text(license.iecNo))) return 'IEC No must be 10 letters / digits';
  if (!text(license.licenseNumber)) return 'Please Enter Licence No..!!';
  if (!text(license.regNo)) return 'Please Enter Reg No..!!';
  if (!/^\d{2}$/.test(text(license.schemeCode))) return 'Please Enter Scheme Code!! (2 digits)';
  if (!text(license.licenseType)) return 'Please Enter Licence type!!';
  if (!license.validUpTo) return 'Valid up to date is required';
  if (text(license.portCode) && !PORT_CODE.test(text(license.portCode).toUpperCase())) return 'Port Code must be like INDEL4';
  if (license.baseOn === 'D' && !(number(license.dutyTotal) > 0)) return 'Please Enter Duty Total..!! (the licence is Base On Duty)';
  if (text(license.notificationSrNo) && !text(license.notificationNo)) return 'Please Enter Notification No..!! (a Serial No is filled)';
  return '';
};

const isExpired = (license) => Boolean(license.validUpTo) && new Date(license.validUpTo) < new Date();

const LIST = {
  title: 'Search License',
  searchPlaceholder: 'Search Licence No, Reg No, IEC or Party...',
  primaryText: (license) => license.licenseNumber,
  secondaryText: (license) => (
    <>
      {license.partyName} · {license.licenseType}{license.regNo ? ' · Reg ' + license.regNo : ''} ·{' '}
      <span className={isExpired(license) ? 'tw:text-destructive' : 'tw:text-success'}>EXP: {toDashDate(license.validUpTo) || 'N/A'}</span>
    </>
  ),
};

// the saved lists get a key each for the grids; dates come back as dates
const toFormRecord = (record) => ({
  ...record,
  licenseDate: text(record.licenseDate).slice(0, 10),
  regDate: text(record.regDate).slice(0, 10),
  // a licence from before these boxes is debited by quantity
  baseOn: record.baseOn === 'D' ? 'D' : 'Q',
  exportItems: (record.exportItems || []).map((item) => ({ ...item, key: newKey() })),
  importItems: (record.importItems || []).map((item) => ({ ...item, key: newKey() })),
});

const prepareSave = (form) => ({
  ...form,
  iecNo: text(form.iecNo).toUpperCase(),
  totalCif: text(form.totalCif) === '' ? null : number(form.totalCif),
  portCode: text(form.portCode).toUpperCase(),
  baseOn: form.baseOn === 'D' ? 'D' : 'Q',
  // a licence debited by quantity has no duty total, as iCAFFE hides the box
  dutyTotal: form.baseOn === 'D' && text(form.dutyTotal) !== '' ? number(form.dutyTotal) : null,
  exportItems: (form.exportItems || []).map(({ key, id, ...item }) => item),
  importItems: (form.importItems || []).map(({ key, id, ...item }) => item),
});

const nextSerial = (list, field) => (list || []).reduce((highest, item) => Math.max(highest, parseInt(item[field], 10) || 0), 0) + 1;

export default function LicenseMasterForm() {
  const master = useMasterRecords({
    resource: 'licenses',
    emptyRecord: EMPTY_LICENSE,
    listParams: ALL_ROWS,
    searchFields: SEARCH_FIELDS,
    validate: validateLicense,
    describe: (license) => `license ${license.licenseNo || license.licenseNumber || ''}`,
    toFormRecord,
    prepareSave,
  });
  const exportItems = master.form.exportItems || [];
  const importItems = master.form.importItems || [];

  const changeList = (listName, change) => master.setForm((current) => ({ ...current, [listName]: change(current[listName] || []) }));
  const setItem = (listName, key, field) => (value) => changeList(listName, (list) => list.map((item) => (item.key === key ? { ...item, [field]: value } : item)));
  const addExportItem = () => changeList('exportItems', (list) => [...list, { key: newKey(), slnoE: String(nextSerial(list, 'slnoE')), itemDesc: '', qty: '', unit: '' }]);
  const addImportItem = () => changeList('importItems', (list) => {
    const slnoE = String(list.length ? list[list.length - 1].slnoE : (exportItems[0] && exportItems[0].slnoE) || '');
    const sameExport = list.filter((item) => String(item.slnoE) === slnoE);
    return [...list, { key: newKey(), slnoE, slnoC: String(nextSerial(sameExport, 'slnoC')), itemDesc: '', itemType: 'IMP', qty: '', unit: '', balanceQty: '', cifCurrency: '', totalCif: '' }];
  });
  const removeItem = (listName, key) => changeList(listName, (list) => list.filter((item) => item.key !== key));

  const exportOf = (slnoE) => exportItems.find((item) => String(item.slnoE) === String(slnoE));
  const rateOf = (item) => {
    const exportItem = exportOf(item.slnoE);
    if (!exportItem || !(number(exportItem.qty) > 0) || !(number(item.qty) > 0)) return '';
    return Number((number(item.qty) / number(exportItem.qty)).toFixed(5)) + ' ' + (text(item.unit) || '') + ' per ' + (text(exportItem.unit) || 'unit');
  };

  const textCell = (listName, field, { upper = true, className } = {}) => (item) => (
    <Input data-allow-text="" className={cn(upper && 'tw:uppercase', className)} value={item[field] ?? ''}
      onChange={(event) => setItem(listName, item.key, field)(upper ? event.target.value.toUpperCase() : event.target.value)} />
  );
  const numberCell = (listName, field) => (item) => (
    <NumberInput align="right" value={item[field] ?? ''} onValueChange={setItem(listName, item.key, field)} />
  );
  const removeCell = (listName, title) => (item) => (
    <Button size="icon-sm" variant="destructive" title={title} onClick={() => removeItem(listName, item.key)}><X /></Button>
  );

  const exportColumns = [
    { key: 'slnoE', header: 'Exp Sr No (E) *', width: 90, cell: textCell('exportItems', 'slnoE', { upper: false }) },
    { key: 'itemDesc', header: 'Item Desc *', cell: textCell('exportItems', 'itemDesc', { className: 'tw:min-w-[220px]' }) },
    { key: 'qty', header: 'Quantity *', width: 110, cell: numberCell('exportItems', 'qty') },
    { key: 'unit', header: 'UQC *', width: 70, cell: textCell('exportItems', 'unit') },
    { key: 'remove', header: '', width: 40, cell: removeCell('exportItems', 'Remove this export item') },
  ];
  const exportSerials = exportItems.map((item) => String(item.slnoE)).filter(Boolean);
  const importColumns = [
    {
      key: 'slnoE', header: 'Exp Sr No (E) *', width: 90,
      cell: (item) => <SelectBox options={exportSerials.length ? exportSerials : ['']} value={String(item.slnoE ?? '')} onValueChange={setItem('importItems', item.key, 'slnoE')} />,
    },
    { key: 'slnoC', header: 'Imp Sr No (C) *', width: 90, cell: textCell('importItems', 'slnoC', { upper: false }) },
    { key: 'itemDesc', header: 'Import Item Desc *', cell: textCell('importItems', 'itemDesc', { className: 'tw:min-w-[200px]' }) },
    { key: 'itemType', header: 'Type *', width: 120, cell: (item) => <SelectBox options={ITEM_TYPES} value={item.itemType || 'IMP'} onValueChange={setItem('importItems', item.key, 'itemType')} /> },
    { key: 'qty', header: 'Quantity *', width: 110, cell: numberCell('importItems', 'qty') },
    { key: 'unit', header: 'UQC', width: 70, cell: textCell('importItems', 'unit') },
    { key: 'rate', header: 'Per export unit', width: 140, className: 'tw:text-[11px] tw:text-muted-foreground', cell: rateOf },
    { key: 'balanceQty', header: 'Balance Qty', width: 110, cell: numberCell('importItems', 'balanceQty') },
    { key: 'cifCurrency', header: 'CIF Curr', width: 70, cell: textCell('importItems', 'cifCurrency') },
    { key: 'totalCif', header: 'Total CIF', width: 110, cell: numberCell('importItems', 'totalCif') },
    { key: 'remove', header: '', width: 40, cell: removeCell('importItems', 'Remove this import item') },
  ];

  const columns = [
    { key: 'licenseNumber', header: 'License No', cell: (license) => <Badge variant="info">{license.licenseNumber}</Badge> },
    { key: 'regNo', header: 'Reg No' },
    { key: 'partyName', header: 'Importer Name', className: 'tw:font-semibold' },
    {
      key: 'validUpTo',
      header: 'Valid Till',
      cell: (license) => (
        <span className={cn('tw:font-semibold', isExpired(license) ? 'tw:text-destructive' : 'tw:text-success')}>
          {toDashDate(license.validUpTo)} {isExpired(license) ? '(EXPIRED)' : ''}
        </span>
      ),
    },
    activeColumn,
    masterActionsColumn({ onEdit: master.editRecord, onSwitch: master.switchActive }),
  ];

  return (
    <MasterPage master={master} list={LIST} icon={FileBadge} formTitle="Licence Master" columns={columns} emptyText="No License records found.">
      <div className="tw:flex tw:flex-col tw:gap-4">
        <p className="tw:m-0 tw:rounded-md tw:border tw:border-primary tw:bg-primary/10 tw:p-3 tw:text-[11px] tw:leading-normal tw:text-head">
          <span className="tw:flex tw:items-center tw:gap-1 tw:font-bold"><AlertTriangle className="tw:size-3.5" /> LICENSE VALIDITY:</span>
          EXPIRED LICENSES ARE SHOWN IN RED IN THE LIST BELOW. NO REMINDER MAIL IS SENT FROM HERE - CHECK THE VALID TILL DATE BEFORE USING A LICENSE.
        </p>
        <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-4 tw:md:grid-cols-4">
          <TextField master={master} name="partyName" label="Importer Name" required upper placeholder="Exporter's name" className="tw:md:col-span-2" />
          <TextField master={master} name="iecNo" label="IEC No" required upper maxLength={10} placeholder="10 characters" />
          <SelectField master={master} name="licenseType" label="Licence Type" required options={LICENSE_TYPES} />
          <TextField master={master} name="licenseNumber" label="Licence No" required upper maxLength={20} placeholder="e.g. 0510008432" />
          <DateField master={master} name="licenseDate" label="Licence Date" />
          <TextField master={master} name="regNo" label="File No / Regn No" required upper maxLength={25} />
          <DateField master={master} name="regDate" label="File Dt / Regn Dt" />
          <TextField master={master} name="schemeCode" label="Scheme Code" required maxLength={2} placeholder="e.g. 03" />
          <DateField master={master} name="validUpTo" label="Valid Up To" required />
          <NumberField master={master} name="totalCif" label="Total CIF" />
          <div className="tw:flex tw:items-end tw:gap-4">
            <TextField master={master} name="cifCurrency" label="Total CIF Curr" upper maxLength={3} className="tw:flex-1" />
            <CheckField master={master} />
          </div>
        </div>

        <section className="tw:flex tw:flex-col tw:gap-2">
          <span className="tw:text-[12px] tw:font-bold tw:text-head">Import use (as in the Licence Master of the Import side)</span>
          <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-4 tw:md:grid-cols-4">
            <TextField master={master} name="uniqueRefNo" label="Unique Ref. No" upper maxLength={50} />
            <TextField master={master} name="portCode" label="Port Code (registered at)" upper maxLength={6} placeholder="e.g. INDEL4" />
            <SelectField master={master} name="baseOn" label="Base On" options={BASE_ON} />
            <NumberField master={master} name="dutyTotal" label="Duty Total" disabled={master.form.baseOn !== 'D'} placeholder={master.form.baseOn === 'D' ? '0.00' : 'only for Base On Duty'} />
            <SelectField master={master} name="addlDutyExemption" label="Addl. Duty Exemption Reqd" options={ADDL_DUTY_EXEMPTION} />
            <TextField master={master} name="notificationNo" label="Notification" maxLength={10} placeholder="e.g. 018/2015" />
            <TextField master={master} name="notificationSrNo" label="Serial No." upper maxLength={10} />
          </div>
        </section>

        <section className="tw:flex tw:flex-col tw:gap-2">
          <div className="tw:flex tw:items-center tw:justify-between">
            <span className="tw:text-[12px] tw:font-bold tw:text-head">Export Items</span>
            <Button size="sm" onClick={addExportItem}><Plus /> Add export item</Button>
          </div>
          <DataTable columns={exportColumns} rows={exportItems} rowKey="key" mobileCards={false} emptyText="No export item yet." containerClassName="tw:rounded-sm tw:border tw:border-border" />
        </section>

        <section className="tw:flex tw:flex-col tw:gap-2">
          <div className="tw:flex tw:items-center tw:justify-between">
            <span className="tw:text-[12px] tw:font-bold tw:text-head">Import Items (under an export item)</span>
            <Button size="sm" disabled={!exportItems.length} onClick={addImportItem} title={exportItems.length ? '' : 'Add an export item first'}><Plus /> Add import item</Button>
          </div>
          <DataTable columns={importColumns} rows={importItems} rowKey="key" mobileCards={false} emptyText="No import item yet." containerClassName="tw:rounded-sm tw:border tw:border-border" />
        </section>
      </div>
      <p className="tw:mt-4 tw:mb-0 tw:text-[11px] tw:text-muted-foreground">
        * On the Export screen (Scheme &gt; License), Sn E / Sn C of a licence row bring the import item from here, and Qty = import qty / export qty x the shipment&apos;s Exp Qty.
      </p>
    </MasterPage>
  );
}
