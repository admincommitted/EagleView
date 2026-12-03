import { PlusCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, DataTable, Field, Input, Section, SelectBox } from '@/components/ui';
import { CTX_TYPES } from '../partyMasterData';
import { ButtonCell, CheckField, PARTY_FLEX_ROW } from './formBits';

// ICEGATE takes 35 characters per address line and city
const ICEGATE_LINE = 35;

const textColumn = (key, header, read = (address) => address[key], className) => ({ key, header, className, cell: read });
const flagColumn = (key, header) => ({
  key, header, align: 'center',
  cell: (address) => <Checkbox checked={Boolean(address[key])} disabled />,
});

const ADDRESS_COLUMNS = [
  textColumn('branchName', 'Branch Name', (address) => address.branchName || address.branch, 'tw:font-medium'),
  textColumn('address1', 'Address1', (address) => address.address1 || address.address, 'tw:min-w-[200px] tw:whitespace-normal'),
  textColumn('address2', 'Address2'),
  textColumn('city', 'City'),
  textColumn('pinCode', 'Pin Code', (address) => address.pinCode || address.zip),
  textColumn('state', 'State'),
  textColumn('country', 'Country'),
  textColumn('ctxType', 'CTX Type'),
  textColumn('ctxState', 'CTX State'),
  textColumn('regNo', 'Reg. No', (address) => address.regNo || address.gstin),
  textColumn('phone', 'Phone'),
  textColumn('mobile', 'Mobile'),
  textColumn('fax', 'Fax'),
  textColumn('email1', 'Email1'),
  textColumn('email2', 'Email2'),
  textColumn('website', 'Website'),
  textColumn('tanNo', 'TAN No'),
  textColumn('unlocCity', 'UNLOC City'),
  flagColumn('disabled', 'Disabled'),
  flagColumn('sez', 'SEZ'),
  flagColumn('gstExempted', 'GST Exempted'),
  textColumn('sezWarehouseCode', 'SEZ Warehouse Code'),
];

const CITY_NOTE = (
  <span className="tw:text-[10px] tw:normal-case tw:text-warning" title="ICEGATE takes 35; AWB / IATA EDI keeps the first 17 characters of the city">AWB keeps 17</span>
);

// the boxes of one branch address; Add / Update puts it in the branch table below
export default function PartyAddressSection({ ctx }) {
  const {
    addressFormData, setAddressField, setAddressCountry, setAddressCtxState, setAddressPin, isIndia, statesOf,
    isEditingAddress, saveAddress, globalLocations,
  } = ctx;
  const stateOptions = [...new Set(statesOf(addressFormData.country).map((state) => state.stateName).filter(Boolean))];
  const countryOptions = globalLocations.map((location) => ({ value: location.code, label: `${location.code} - ${location.name}` }));

  const textField = (field, label, placeholder, { required, limitToLine, value, onChange, note, className, ...input } = {}) => {
    const text = value ?? addressFormData[field] ?? '';
    const atLimit = limitToLine && text.length >= ICEGATE_LINE;
    return (
      <Field label={label} required={required} note={note} className={className}>
        <Input data-allow-text="" required={required} placeholder={placeholder} value={text}
          maxLength={limitToLine ? ICEGATE_LINE : undefined} title={atLimit ? 'Max 35 characters reached!' : undefined}
          className={cn(atLimit && 'tw:ring-2 tw:ring-destructive/50')}
          onChange={(event) => (onChange ? onChange(event.target.value) : setAddressField(field, event.target.value))} {...input} />
      </Field>
    );
  };
  const flagField = (field, label) => (
    <CheckField label={label} checked={addressFormData[field]} onCheckedChange={(checked) => setAddressField(field, checked)} />
  );

  return (
    <Section title="Party Address">
      <div className={PARTY_FLEX_ROW}>
        <Field label="Sr. No" required className="tw:w-[76px] tw:shrink-0">
          <Input required data-allow-text="" placeholder="SR. NO" value={addressFormData.branchSrNo || ''}
            onChange={(event) => setAddressField('branchSrNo', event.target.value)} />
        </Field>
        <CheckField label="Default" labelClassName="tw:font-bold" checked={addressFormData.default} onCheckedChange={(checked) => setAddressField('default', checked)} />
        {textField('branchName', 'Branch Name', 'BRANCH NAME', { value: addressFormData.branchName || addressFormData.branch || '', className: 'tw:min-w-[130px] tw:flex-1' })}
        {textField('contactPerson', 'Contact', 'CONTACT PERSON', { className: 'tw:min-w-[120px] tw:flex-1' })}
        {textField('address1', 'Address1', 'ADDRESS LINE 1', { required: true, limitToLine: true, className: 'tw:min-w-[165px] tw:flex-[1.35]' })}
        {textField('address2', 'Address2', 'ADDRESS LINE 2', { limitToLine: true, className: 'tw:min-w-[150px] tw:flex-[1.2]' })}
      </div>

      <div className={PARTY_FLEX_ROW}>
        {textField('city', 'City', 'CITY', { required: true, limitToLine: true, note: (addressFormData.city || '').length > 17 && CITY_NOTE, className: 'tw:min-w-[115px] tw:flex-1' })}
        <Field label="Country" required className="tw:min-w-[135px] tw:flex-[1.1]">
          <SelectBox options={countryOptions} value={addressFormData.country || ''} onValueChange={setAddressCountry} placeholder="SELECT COUNTRY" clearable clearLabel="SELECT COUNTRY" />
        </Field>
        <Field label="State" required className="tw:min-w-[125px] tw:flex-1">
          <SelectBox options={stateOptions} value={addressFormData.state || ''} onValueChange={(value) => setAddressField('state', value)} placeholder="SELECT STATE" clearable clearLabel="SELECT STATE" />
        </Field>
        {textField('pinCode', 'Pin', 'PIN CODE', {
          required: true, onChange: setAddressPin, maxLength: isIndia ? 6 : 9,
          title: 'India: 6 digits (ICEGATE). Other countries: up to 9 (AWB / IATA EDI)',
          className: 'tw:w-[86px] tw:shrink-0',
        })}
        <Field label="CTX Type" className="tw:min-w-[115px] tw:flex-[0.9]">
          <SelectBox required options={CTX_TYPES} value={addressFormData.ctxType || ''} onValueChange={(value) => setAddressField('ctxType', value)} placeholder="Select" />
        </Field>
        <Field label="CTX State" className="tw:min-w-[160px] tw:flex-[1.1]">
          <SelectBox options={stateOptions} value={addressFormData.ctxState || ''} onValueChange={setAddressCtxState} placeholder="SELECT" clearable clearLabel="SELECT" />
          <Input data-allow-text="" placeholder="CODE" aria-label="CTX State Code" className="tw:w-[54px] tw:shrink-0" value={addressFormData.ctxCode || ''} onChange={(event) => setAddressField('ctxCode', event.target.value)} />
        </Field>
      </div>

      <div className={PARTY_FLEX_ROW}>
        {textField('regNo', 'Reg. No', 'REG. NO', { required: true, value: addressFormData.regNo || addressFormData.gstin || '', className: 'tw:min-w-[130px] tw:flex-1' })}
        {textField('phone', 'Phone', 'PHONE NO.', { className: 'tw:w-[105px] tw:shrink-0' })}
        {textField('mobile', 'Mobile', 'MOBILE NO.', { className: 'tw:w-[105px] tw:shrink-0' })}
        {textField('fax', 'Fax', 'FAX NO.', { className: 'tw:w-[86px] tw:shrink-0' })}
        {textField('email', 'Email1', 'EMAIL ID 1', { className: 'tw:min-w-[135px] tw:flex-[1.1]' })}
        {textField('email2', 'Email2', 'EMAIL ID 2', { className: 'tw:min-w-[135px] tw:flex-[1.1]' })}
        {textField('website', 'Website', 'WEBSITE', { className: 'tw:min-w-[125px] tw:flex-1' })}
      </div>

      <div className={PARTY_FLEX_ROW}>
        {textField('tanNo', 'TAN No', 'PARTY TAN NO', { className: 'tw:w-[98px] tw:shrink-0' })}
        {textField('unlocCity', 'UNLOC City', 'UNLOC CODE CITY', { className: 'tw:w-[98px] tw:shrink-0' })}
        {textField('sezWarehouseCode', 'SEZ Warehouse Code', 'SEZ WAREHOUSE CODE', { className: 'tw:w-[140px] tw:shrink-0' })}
        {flagField('disabled', 'Disabled')}
        {flagField('sez', 'Sez')}
        {flagField('gstExempted', 'GST Exempted')}
        <ButtonCell className="tw:ml-auto">
          <Button variant="default" size="sm" onClick={saveAddress}><PlusCircle /> {isEditingAddress ? 'Update' : 'Add'}</Button>
        </ButtonCell>
      </div>
    </Section>
  );
}

// the branch addresses saved for the party
export function PartyAddressTable({ ctx }) {
  const { editAddress, deleteAddress, makeDefaultAddress, selectedParty } = ctx;
  const addresses = selectedParty?.addresses || [];
  const columns = [
    { key: 'edit', header: 'Edit', cell: (address) => <Button variant="link" size="sm" onClick={() => editAddress(address)}>Edit</Button> },
    { key: 'delete', header: 'Delete', cell: (_, index) => <Button variant="link" size="sm" className="tw:text-destructive" onClick={() => deleteAddress(index)}>Delete</Button> },
    { key: 'branchSrNo', header: 'Sr. No', align: 'center', className: 'tw:font-semibold tw:text-primary' },
    {
      key: 'default', header: 'Default', align: 'center',
      cell: (address, index) => <Checkbox aria-label="Default address" checked={Boolean(address.default)} onCheckedChange={(checked) => checked === true && makeDefaultAddress(index)} />,
    },
    ...ADDRESS_COLUMNS,
  ];
  return (
    <DataTable columns={columns} rows={addresses} rowKey={(_, index) => index} className="tw:min-w-[2200px]"
      emptyText="No branch addresses saved for this party." containerClassName="tw:min-h-[140px] tw:rounded-lg tw:border tw:border-border" />
  );
}
