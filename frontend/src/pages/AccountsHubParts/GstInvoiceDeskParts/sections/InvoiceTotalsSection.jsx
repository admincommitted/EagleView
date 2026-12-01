import { Field, Input, fieldGridClass } from '@/components/ui';
import { Box, inr } from '../../ui';
import { isForeignCurrency, num, round2 } from '../gstMath';
import { ReadOnlyBox } from './formParts';

export default function InvoiceTotalsSection({ desk }) {
  const { head, setField, calc } = desk;
  const foreignTotal = isForeignCurrency(head.currency) && num(head.exRate) ? ' (' + head.currency + ' ' + inr(calc.total / num(head.exRate)) + ')' : '';
  const figures = [['Gross (INR)', calc.gross], ['IGST', calc.igst], ['CGST', calc.cgst], ['SGST', calc.sgst], ['Round Off', calc.roundOff]];
  return (
    <Box pad={8} bodyClassName={fieldGridClass()}>
      {figures.map(([label, value]) => <Field key={label} label={label}><ReadOnlyBox value={inr(value)} /></Field>)}
      <Field label={'Invoice Total' + foreignTotal}><ReadOnlyBox value={inr(calc.total)} className="tw:font-extrabold tw:text-head" /></Field>
      <Field label="Advance"><Input value={head.advance} onChange={(event) => setField('advance', event.target.value)} placeholder="0.00" /></Field>
      <Field label="Payable"><ReadOnlyBox value={inr(round2(calc.total - num(head.advance)))} className="tw:font-extrabold" /></Field>
      <Field label="Remarks (printed)" span={2}><Input data-allow-text value={head.remarks} onChange={(event) => setField('remarks', event.target.value)} placeholder="Remarks" /></Field>
    </Box>
  );
}
