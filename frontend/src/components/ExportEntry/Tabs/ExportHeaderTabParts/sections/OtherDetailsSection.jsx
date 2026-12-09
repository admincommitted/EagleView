import { Fragment } from 'react';
import { Field, fieldGridClass, Input, Section, SelectBox } from '@/components/ui';
import { TextField } from '../helpers';

const SHIPMENT_TYPES = [
  { value: 'FCL', label: 'FCL - Full Container Load' },
  { value: 'LCL', label: 'LCL - Less than Container Load' },
  { value: 'BULK', label: 'Bulk' },
];

// 6 boxes per line; short codes and the rupee amounts take half a box (field-half)
const OTHER_FIELDS = [
  { name: 'autoField_11', label: 'EPZ/ICD', className: 'field-half' },
  { name: 'autoField_12', special: 'pan', className: 'field-half' },
  { name: 'drawbackAcNo', special: 'drawback' },
  { name: 'forexCode', label: 'Fr Bank', placeholder: 'FOREX CODE' },
  { name: 'autoField_13', label: 'User Job No' },
  { name: 'docketOwner', label: 'Docket Owner', placeholder: 'DOCKET OWNER' },
  { name: 'shipmentType', special: 'shipmentType' },
  { name: 'exciseRs', label: 'Excise Rs', placeholder: 'EXCISE RS', className: 'field-half' },
  { name: 'customRs', label: 'Custom Rs.', placeholder: 'CUSTOM RS', className: 'field-half' },
  { name: 'cessAmt', label: 'Cess Amount', placeholder: 'CESS AMT', className: 'field-half' },
  { name: 'dbkRs', label: 'DBK Rs.', placeholder: 'DBK RS', fromItems: 'the drawback rows', className: 'field-half' },
  { name: 'fobRs', label: 'FOB Rs.', placeholder: 'FOB RS', fromItems: 'the item FOB values', className: 'field-half' },
  { name: 'ifscCd', label: 'IFSC Code', placeholder: 'IFSC CD' },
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
    <Section title="Other Details" bodyClassName={fieldGridClass()}>
      {OTHER_FIELDS.map(({ special, fromItems, ...field }) => (
        <Fragment key={field.name}>
          {special ? specialFields[special](field.className) : <TextField {...field} {...totalProps(fromItems)} exportData={exportData} onChange={handleChange} />}
        </Fragment>
      ))}
    </Section>
  );
}
