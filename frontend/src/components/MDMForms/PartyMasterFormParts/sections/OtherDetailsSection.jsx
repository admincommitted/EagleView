import { PlusCircle } from 'lucide-react';
import { Button, DataTable, Section, fieldGridClass } from '@/components/ui';
import { ButtonCell, FormBox, RecordTextField } from './formBits';

// in reading order, line by line
const AD_CODE_FIELDS = [
  { field: 'adCode', label: 'AD Code', placeholder: 'AD CODE', required: true },
  { field: 'forexCode', label: 'Forex Code', placeholder: 'FOREX CODE' },
  { field: 'bankName', label: 'Bank Name', placeholder: 'BANK NAME' },
  { field: 'bankAddress', label: 'Bank Address', placeholder: 'ADDRESS' },
  { field: 'serialNo', label: 'Serial No', placeholder: 'SERIAL NO' },
  { field: 'loadingPort', label: 'Loading Port', placeholder: 'LOADING PORT', optional: true },
  { field: 'branchAddress', label: 'Branch Address [If any]', placeholder: 'BRANCH ADDRESS', optional: true },
];
const AD_CODE_COLUMNS = [
  { key: 'serialNo', header: 'Sr. No' },
  { key: 'adCode', header: 'AD Code' },
  { key: 'bankName', header: 'Bank Name' },
  { key: 'bankAddress', header: 'Bank Address' },
  { key: 'forexCode', header: 'Forex Code' },
  { key: 'loadingPort', header: 'Loading Port' },
  { key: 'branchAddress', header: 'AD Code Address' },
];

const DRAWBACK_FIELDS = [
  { field: 'adCode', label: 'AD Code', placeholder: 'AD CODE', required: true },
  { field: 'accountNo', label: 'Account No', placeholder: 'ACCOUNT NO' },
  { field: 'bankName', label: 'Bank Name', placeholder: 'BANK NAME' },
  { field: 'bankAddress', label: 'Bank Address', placeholder: 'ADDRESS' },
  { field: 'ifscCode', label: 'IFSC Code', placeholder: 'IFSC CODE' },
];
const DRAWBACK_COLUMNS = [
  { key: 'adCode', header: 'AD Code' },
  { key: 'accountNo', header: 'Account No' },
  { key: 'ifscCode', header: 'IFSC Code' },
  { key: 'bankName', header: 'Bank Name' },
  { key: 'bankAddress', header: 'Bank Address' },
];

// the boxes of one bank account, its Add button, and the accounts added so far below the box
function AccountPanel({ title, fields, record, onChange, onAdd, columns, rows, onRemove }) {
  const gridColumns = [
    { key: 'edit', header: 'Edit', cell: () => <span className="tw:text-primary">Edit</span> },
    { key: 'delete', header: 'Delete', cell: (_, index) => <Button variant="link" size="sm" className="tw:text-destructive" onClick={() => onRemove(index)}>Delete</Button> },
    ...columns,
  ];
  return (
    <>
      <FormBox>
        <Section title={title} bodyClassName={fieldGridClass()}>
          {fields.map(({ field, label, placeholder, required, optional }) => (
            <RecordTextField key={field} field={field} label={label} placeholder={placeholder} required={required} record={record} onChange={onChange}
              inputClassName={optional ? 'tw:bg-success/5 tw:uppercase' : 'tw:uppercase'} />
          ))}
          <ButtonCell>
            <Button variant="default" size="sm" onClick={onAdd}><PlusCircle /> Add</Button>
          </ButtonCell>
        </Section>
      </FormBox>
      <DataTable columns={gridColumns} rows={rows} rowKey={(_, index) => index} emptyText="" containerClassName="tw:rounded-lg tw:border tw:border-border" />
    </>
  );
}

export default function OtherDetailsSection({ ctx }) {
  const { selectedParty, adCodeFormData, setAdCodeField, addAdCode, removeAdCode, drawbackFormData, setDrawbackField, addDrawback, removeDrawback } = ctx;
  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <AccountPanel title="AD Code Details" fields={AD_CODE_FIELDS} record={adCodeFormData} onChange={setAdCodeField} onAdd={addAdCode}
        columns={AD_CODE_COLUMNS} rows={selectedParty?.adCodes || []} onRemove={removeAdCode} />
      <AccountPanel title="Drawback A/C Details" fields={DRAWBACK_FIELDS} record={drawbackFormData} onChange={setDrawbackField} onAdd={addDrawback}
        columns={DRAWBACK_COLUMNS} rows={selectedParty?.drawbackAccounts || []} onRemove={removeDrawback} />
    </div>
  );
}
