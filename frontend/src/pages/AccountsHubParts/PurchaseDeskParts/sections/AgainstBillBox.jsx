import { Copy } from 'lucide-react';
import { Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import { Box, Btn, fmtDate, inr } from '../../ui';

const billLabel = (bill) => (bill.billNo || '-') + ' / ' + bill.voucherNumber + ' / ' + fmtDate(bill.date) + ' / ' + inr(bill.amount) + (bill.credited ? ' (credited ' + inr(bill.credited) + ')' : '');

// the vendor bill a credit note is set against
export function AgainstBillBox({ form }) {
  const { bill, bills, header, setHeaderField, vendor } = form;
  const placeholder = vendor ? (bills.length ? 'Choose the bill' : 'No bills of this vendor') : 'Choose the party first';
  // a bill with nothing left to credit can't be picked (unless it is the one already chosen)
  const options = bills
    .filter((item) => item.left > 0 || String(item.id) === String(header.against))
    .map((item) => ({ value: item.id, label: billLabel(item) }));
  const amountField = (label, value, className = 'tw:text-right') => (
    <Field label={label}><Input readOnly className={className} value={bill ? inr(value) : ''} /></Field>
  );
  return (
    <Box title="Against Bill" right={bill ? <Btn small kind="ghost" onClick={form.copyFromBill}><Copy size={11} /> Copy charges from this bill</Btn> : null}>
      <FieldGrid>
        <Field label="Bill" required>
          <SelectBox options={options} value={header.against} onValueChange={setHeaderField('against')} disabled={!vendor} required={!bill} placeholder={placeholder} />
        </Field>
        {amountField('Bill Amount', bill?.amount)}
        {amountField('Already Credited', bill?.credited)}
        {amountField('Can Still Credit', bill?.left, 'tw:text-right tw:font-extrabold')}
        <Field label="Reason">
          <Input data-allow-text value={header.cnReason} onChange={(event) => setHeaderField('cnReason')(event.target.value)} placeholder="Rate difference, short shipment, discount ..." />
        </Field>
      </FieldGrid>
    </Box>
  );
}
