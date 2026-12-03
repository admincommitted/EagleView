import { Fragment } from 'react';
import { Field, Input, Section, SelectBox } from '@/components/ui';
import { TextField } from '../helpers';

const SHIPMENT_TYPES = [
  { value: 'FCL', label: 'FCL - Full Container Load' },
  { value: 'LCL', label: 'LCL - Less than Container Load' },
  { value: 'BULK', label: 'Bulk' },
];

// 12-track grid (2 cols = standard 1/6 row, 1 col = half width for short codes) -> all 13 fit cleanly in 2 rows
const OTHER_FIELDS = [
  { name: 'autoField_11', label: 'EPZ/ICD', className: 'tw:lg:col-span-1' },
  { name: 'autoField_12', special: 'pan', className: 'tw:lg:col-span-1' },
  { name: 'drawbackAcNo', special: 'drawback', className: 'tw:lg:col-span-2' },
  { name: 'forexCode', label: 'Fr Bank', placeholder: 'FOREX CODE', className: 'tw:lg:col-span-2' },
  { name: 'autoField_13', label: 'User Job No', className: 'tw:lg:col-span-2' },
  { name: 'docketOwner', label: 'Docket Owner', placeholder: 'DOCKET OWNER', className: 'tw:lg:col-span-2' },
  { name: 'shipmentType', special: 'shipmentType', className: 'tw:lg:col-span-2' },
  { name: 'exciseRs', label: 'Excise Rs', placeholder: 'EXCISE RS', className: 'tw:lg:col-span-2' },
  { name: 'customRs', label: 'Custom Rs.', placeholder: 'CUSTOM RS', className: 'tw:lg:col-span-2' },
  { name: 'cessAmt', label: 'Cess Amount', placeholder: 'CESS AMT', className: 'tw:lg:col-span-2' },
  { name: 'dbkRs', label: 'DBK Rs.', placeholder: 'DBK RS', fromItems: 'the drawback rows', className: 'tw:lg:col-span-2' },
  { name: 'fobRs', label: 'FOB Rs.', placeholder: 'FOB RS', fromItems: 'the item FOB values', className: 'tw:lg:col-span-2' },
  { name: 'ifscCd', label: 'IFSC Code', placeholder: 'IFSC CD', className: 'tw:lg:col-span-2' },
];

export default function OtherDetailsSection({ ctx }) {
  const { exportData, setExportData, setField, handleChange, hasDrawback, totalsFromItems } = ctx;
  // once the job has items these totals are worked out from them, so a typed amount would only be replaced
  const totalProps = (fromItems) => (fromItems && totalsFromItems ? { readOnly: true, title: `Total of ${fromItems} (Items tab)` } : {});
  const changePan = (event) => {
    const pan = event.target.value.toUpperCase();
    setExportData((prev) => ({ ...prev, autoField_12: pan, panNo: pan }));
  };

  const specialFields = {
    drawback: (className) => (
      <TextField label="Drawback A/C No" name="drawbackAcNo" placeholder="DRAWBACK A/C NO" required={hasDrawback} className={className}
        title={hasDrawback ? 'Needed: the job has drawback items' : 'Needed only when an item claims drawback'} exportData={exportData} onChange={handleChange} />
    ),
    pan: (className) => (
      <Field label="PAN No" className={className}>
        <Input name="autoField_12" maxLength={10} value={exportData.autoField_12 || exportData.panNo || ''} onChange={changePan} />
      </Field>
    ),
    shipmentType: (className) => (
      <Field label="Shipment Type" className={className}>
        <SelectBox clearable clearLabel="Select" placeholder="Select" className="tw:w-full" options={SHIPMENT_TYPES} value={exportData.shipmentType || ''} onValueChange={setField('shipmentType')} />
      </Field>
    ),
  };

  return (
    <Section title="Other Details" bodyClassName="tw:grid tw:grid-cols-2 tw:items-start tw:gap-x-1.5 tw:gap-y-1.5 tw:sm:grid-cols-4 tw:lg:grid-cols-12">
      {OTHER_FIELDS.map(({ special, fromItems, ...field }) => (
        <Fragment key={field.name}>
          {special ? specialFields[special](field.className) : <TextField {...field} {...totalProps(fromItems)} exportData={exportData} onChange={handleChange} />}
        </Fragment>
      ))}
    </Section>
  );
}
