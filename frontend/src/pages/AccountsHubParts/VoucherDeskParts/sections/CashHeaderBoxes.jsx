import { DateInput, Field, FieldGrid, Input, NumberInput, SelectBox } from '@/components/ui';
import { Box, LedgerPicker, PartyNote, inr } from '../../ui';
import { num } from '../amounts';
import { CURRENCIES, DIVISION_OPTIONS, PAY_BY } from '../voucherConfig';
import { BranchSelect } from './BranchSelect';
import { VoucherNoInput } from './VoucherNoInput';

const balanceText = (balance, withGroup) => (balance ? inr(balance.balance) + ' ' + balance.side + (withGroup && balance.groupName ? '  -  ' + balance.groupName : '') : '');

// the boxes on top: voucher, cash / bank book, account, amount and cheque
export function CashHeaderBoxes({ form, editId }) {
  const { header, setHeaderField, entry, setEntryField, look, party, pay } = form;
  const inRupees = entry.currency === 'INR';
  return (
    <Box>
      <FieldGrid>
        <Field label="Branch" required>
          <BranchSelect value={header.branchCode} onChange={setHeaderField('branchCode')} list={form.branches.list} required disabled={!!editId} />
        </Field>
        <Field label="Division" required>
          <SelectBox options={DIVISION_OPTIONS} value={form.division} onValueChange={setHeaderField('division')} placeholder="Select" required={!form.division} disabled={!!editId} />
        </Field>
        <Field label="Voucher No" required><VoucherNoInput header={header} editId={editId} onChange={setHeaderField('voucherNumber')} /></Field>
        <Field label="Date" required><DateInput value={header.date} onValueChange={setHeaderField('date')} /></Field>
        <Field label="Cost Center">
          <SelectBox options={look.cc.map((centre) => ({ value: centre.id, label: centre.name }))} value={header.costCentreId} onValueChange={setHeaderField('costCentreId')} placeholder="Select" clearable clearLabel="Select" />
        </Field>

        <Field label={'Cash/Bank Book (' + form.bankSide + '.)'} required>
          <LedgerPicker id="bank" list={look.banks.length ? look.banks : look.all} value={form.bank} onChange={form.setBank} placeholder="Cash / bank book" mandatory />
        </Field>
        <Field label="Current Balance"><Input readOnly value={balanceText(form.bankBalance)} /></Field>
        <Field label="Reference No"><Input data-allow-text value={header.refNo} onChange={(event) => setHeaderField('refNo')(event.target.value)} /></Field>

        <Field label={'Account (' + (pay ? 'Dr' : 'Cr') + '.)'} required>
          <LedgerPicker id="acc" list={look.all} value={entry.ledgerId} onChange={form.pickParty} placeholder={pay ? 'Paid to' : 'Received from'} mandatory />
        </Field>
        <Field label="GSTIN"><Input readOnly value={party?.gstin || ''} /></Field>
        <Field label="Balance"><Input readOnly value={balanceText(party, true)} /></Field>
        <Field label="Currency"><SelectBox options={CURRENCIES} value={entry.currency} onValueChange={setEntryField('currency')} /></Field>
        <Field label="Ex. Rate"><NumberInput readOnly={inRupees} value={entry.roe} onValueChange={setEntryField('roe')} /></Field>
        <Field label="FC Amount"><NumberInput readOnly={inRupees} value={entry.fcy} onValueChange={setEntryField('fcy')} /></Field>

        <Field label="Amount" required>
          <NumberInput align="right" className="tw:font-extrabold" required={!num(entry.amount)} value={entry.amount} onValueChange={setEntryField('amount')} placeholder="0.00" />
        </Field>
        <Field label="Payment By"><SelectBox options={PAY_BY} value={header.payBy} onValueChange={setHeaderField('payBy')} /></Field>
        <Field label="CHQ/DD/UTR No"><Input data-allow-text value={header.chqNo} onChange={(event) => setHeaderField('chqNo')(event.target.value)} /></Field>
        <Field label="CHQ/DD Date"><DateInput value={header.chqDate} onValueChange={setHeaderField('chqDate')} /></Field>
      </FieldGrid>
      <PartyNote b={party} />
    </Box>
  );
}
