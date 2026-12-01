import { Checkbox, DateInput, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import { Box, LedgerPicker, PartyNote, inr } from '../../ui';
import { DIVISION_OPTIONS } from '../../VoucherDeskParts/voucherConfig';
import { VoucherNoInput } from '../../VoucherDeskParts/sections/VoucherNoInput';
import { SEZ_OPTIONS, SUPPLY_OPTIONS } from '../purchaseConfig';

const textInput = (value, onChange, extra) => <Input data-allow-text value={value} onChange={(event) => onChange(event.target.value)} {...extra} />;

// party, bill no and dates, place of supply, job, HBL / master no, SEZ
export function PurchaseHeaderBox({ form, editId }) {
  const { cfg, header, setHeaderField, creditNote, vendorBalance, look } = form;
  const jobRequired = cfg.needJob && !creditNote;
  const stateText = vendorBalance ? vendorBalance.state || (vendorBalance.gstin ? 'Code ' + vendorBalance.gstin.slice(0, 2) : '') : '';
  return (
    <Box>
      <FieldGrid>
        <Field label="Division" required>
          <SelectBox options={DIVISION_OPTIONS} value={form.division} onValueChange={setHeaderField('division')} placeholder="Select" required={!form.division} disabled={!!editId} />
        </Field>
        <Field label="Voucher No" required><VoucherNoInput header={header} editId={editId} onChange={setHeaderField('voucherNumber')} /></Field>
        <Field label="Date" required><DateInput value={header.date} onValueChange={setHeaderField('date')} /></Field>
        <Field label="Branch">{textInput(header.branchCode, setHeaderField('branchCode'), { placeholder: 'This branch' })}</Field>
        <Field label="Select Party" required>
          <LedgerPicker id="vendor" list={look.creditors.length ? look.creditors : look.all} value={form.vendor} onChange={form.setVendor} autoFocus placeholder="Vendor (Sundry Creditors)" mandatory />
        </Field>
        <Field label="Party GSTIN"><Input readOnly value={vendorBalance?.gstin || ''} /></Field>
        <Field label="State"><Input readOnly value={stateText} /></Field>
        <Field label={creditNote ? 'Credit Note No' : 'Invoice No'} required>
          {textInput(header.billNo, setHeaderField('billNo'), { required: !header.billNo, placeholder: creditNote ? 'Vendor credit note no' : 'Vendor bill no' })}
        </Field>
        <Field label={creditNote ? 'Credit Note Date' : 'Invoice Date'} required><DateInput value={header.billDate} onValueChange={form.setBillDate} /></Field>
        {!creditNote && <Field label="Due Date"><DateInput value={header.dueDate} onValueChange={setHeaderField('dueDate')} /></Field>}
        <Field label="Place Of Supply">
          <SelectBox options={SUPPLY_OPTIONS} value={form.supply} onValueChange={setHeaderField('supply')} disabled={header.isSez} />
        </Field>
        <Field label="Docket / Job No" required={jobRequired}>
          {textInput(header.jobNo, setHeaderField('jobNo'), { required: jobRequired && !header.jobNo, placeholder: cfg.needJob ? 'Job of this bill' : 'Optional' })}
        </Field>
        <Field label="HBL / HAWB No">{textInput(header.hblNo, setHeaderField('hblNo'))}</Field>
        <Field label="Master (MBL / MAWB) No">{textInput(header.mblNo, setHeaderField('mblNo'))}</Field>
        <Field label="SEZ Supplier"><Checkbox checked={!!header.isSez} onCheckedChange={(checked) => setHeaderField('isSez')(checked === true)} /></Field>
        <Field label="SEZ Type">
          <SelectBox options={SEZ_OPTIONS} value={header.sezType} onValueChange={setHeaderField('sezType')} disabled={!header.isSez} />
        </Field>
        <Field label="Party Balance"><Input readOnly value={vendorBalance ? inr(vendorBalance.balance) + ' ' + vendorBalance.side : ''} /></Field>
      </FieldGrid>
      {/* blacklisted / inactive / MSME warnings of the chosen vendor */}
      <PartyNote b={vendorBalance} />
    </Box>
  );
}
