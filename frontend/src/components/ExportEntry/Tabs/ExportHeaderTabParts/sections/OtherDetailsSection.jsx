import { Fragment, useState } from 'react';
import { DateInput, Field, Input, Section, SelectBox } from '@/components/ui';
import { drawbackAccountFields, drawbackAccountRows, isF7 } from '@/utils/f7Lookups';
import LookupWindow from '../../../LookupWindow';
import { TextField } from '../helpers';
import { FIVE_COLUMNS } from '../headerLists';

const LABEL_WIDTH = '100px';
// iCAFFE's list behind F7 on the drawback account box
const ACCOUNT_COLUMNS = [
  { key: 'accountNo', header: 'DBK ACCOUNT', className: 'tw:font-semibold' },
  { key: 'adCode', header: 'AD CODE', width: 100 },
  { key: 'bankName', header: 'BANK NAME', className: 'tw:whitespace-normal' },
  { key: 'ifscCode', header: 'IFSC CODE', width: 120 },
];
// iCAFFE's Shipment Type is the nature of the transaction (the Export Value Declaration ticks Sale / Consignment from it)
const SHIPMENT_TYPES = [
  { value: 'S', label: 'S - Outright Sale' },
  { value: 'C', label: 'C - Consignment Export' },
  { value: 'O', label: 'O - Others' },
];

// in screen order, five to a row; `special` boxes are drawn by OtherDetailsSection itself
const OTHER_FIELDS = [
  { name: 'autoField_11', label: 'EPZ/ICD' },
  { name: 'drawbackAcNo', special: 'drawback' },
  { name: 'forexCode', label: 'Fr Bank', placeholder: 'FOREX CODE' },
  { name: 'autoField_12', special: 'pan' },
  { name: 'autoField_13', label: 'User Job No' },
  { name: 'exciseRs', label: 'Excise Rs', placeholder: 'EXCISE RS' },
  { name: 'customRs', label: 'Custom Rs.', placeholder: 'CUSTOM RS' },
  { name: 'cessAmt', label: 'Cess Amount', placeholder: 'CESS AMT' },
  { name: 'shipmentType', special: 'shipmentType' },
  { name: 'docketOwner', label: 'Docket Owner', placeholder: 'DOCKET OWNER' },
  { name: 'dbkRs', label: 'DBK Rs.', placeholder: 'DBK RS', fromItems: 'the drawback rows' },
  { name: 'fobRs', label: 'FOB Rs.', placeholder: 'FOB RS', fromItems: 'the item FOB values' },
  { name: 'ifscCd', label: 'IFSC Code', placeholder: 'IFSC CD' },
  { name: 'rotationNo', special: 'rotationNo' },
  { name: 'rotationDate', special: 'rotationDate' },
];

export default function OtherDetailsSection({ ctx }) {
  const { exportData, setExportData, setField, handleChange, hasDrawback, totalsFromItems, selectedShipper } = ctx;
  // F7 on Drawback A/C No, as on iCAFFE: the drawback accounts of the exporter; the one picked brings its IFSC code
  const [isAccountListOpen, setIsAccountListOpen] = useState(false);
  const openAccountList = (event) => {
    if (!isF7(event)) return;
    event.preventDefault();
    setIsAccountListOpen(true);
  };
  const pickAccount = (row) => {
    setExportData((prev) => ({ ...prev, ...drawbackAccountFields(row) }));
    setIsAccountListOpen(false);
  };
  // once the job has items these totals are worked out from them, so a typed amount would only be replaced
  const totalProps = (fromItems) => (fromItems && totalsFromItems ? { readOnly: true, title: `Total of ${fromItems} (Items tab)` } : {});
  const changePan = (event) => {
    const pan = event.target.value.toUpperCase();
    setExportData((prev) => ({ ...prev, autoField_12: pan, panNo: pan }));
  };

  const specialFields = {
    drawback: (
      <TextField label="Drawback A/C No" name="drawbackAcNo" placeholder="DRAWBACK A/C NO" required={hasDrawback} labelWidth={LABEL_WIDTH}
        title={(hasDrawback ? 'Needed: the job has drawback items' : 'Needed only when an item claims drawback') + ' - F7: the drawback accounts of the exporter'}
        exportData={exportData} onChange={handleChange} onKeyDown={openAccountList} />
    ),
    pan: (
      <Field label="PAN No" labelWidth={LABEL_WIDTH}>
        <Input name="autoField_12" maxLength={10} value={exportData.autoField_12 || exportData.panNo || ''} onChange={changePan} />
      </Field>
    ),
    // Rotation No and Rotation / LEO Date go together, as on iCAFFE: the one typed alone shows the other as missing
    rotationNo: (
      <Field label="Rotation No" labelWidth={LABEL_WIDTH}>
        <Input name="rotationNo" maxLength={18} inputMode="numeric" placeholder="ROTATION NO" aria-invalid={Boolean(exportData.rotationDate) && !exportData.rotationNo}
          value={exportData.rotationNo || ''} onChange={(event) => setField('rotationNo')(event.target.value.replace(/\D/g, ''))} />
      </Field>
    ),
    rotationDate: (
      <Field label="Rotation/LEO Dt" labelWidth={LABEL_WIDTH}>
        <DateInput value={exportData.rotationDate || ''} onValueChange={setField('rotationDate')} aria-invalid={Boolean(exportData.rotationNo) && !exportData.rotationDate} />
      </Field>
    ),
    shipmentType: (
      <Field label="Shipment Type" labelWidth={LABEL_WIDTH}>
        <SelectBox clearable clearLabel="Select" placeholder="Select" className="tw:w-full" options={SHIPMENT_TYPES} value={exportData.shipmentType || ''} onValueChange={setField('shipmentType')} />
      </Field>
    ),
  };

  return (
    <Section variant="panel" title="Other Details" bodyClassName={FIVE_COLUMNS}>
      <LookupWindow open={isAccountListOpen} title="Drawback Account" columns={ACCOUNT_COLUMNS} rows={drawbackAccountRows(selectedShipper)} onPick={pickAccount} onClose={() => setIsAccountListOpen(false)}
        emptyText={selectedShipper ? 'This exporter has no drawback account in the Party Master.' : 'Pick the exporter of the job first.'} />
      {OTHER_FIELDS.map(({ special, fromItems, ...field }) => (
        <Fragment key={field.name}>
          {special ? specialFields[special] : <TextField {...field} {...totalProps(fromItems)} labelWidth={LABEL_WIDTH} exportData={exportData} onChange={handleChange} />}
        </Fragment>
      ))}
    </Section>
  );
}
