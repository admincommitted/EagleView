import { DateInput, Field, FieldGrid, Input, NumberInput, SelectBox } from '@/components/ui';
import { Box } from '../../ui';
import { CURRENCIES, DIVISION_OPTIONS } from '../voucherConfig';
import { BranchSelect } from './BranchSelect';
import { Notice } from './Notice';
import { VoucherNoInput } from './VoucherNoInput';

export function LinesHeaderBox({ form, cfg, initial, editId }) {
  const { header, setHeaderField, branches, own } = form;
  return (
    <>
      {initial && (
        <Notice tone={editId ? 'warn' : 'info'}>
          {editId
            ? `Modifying ${initial.typeName} ${initial.voucherNumber}. The lines are shown as Dr / Cr entries; after saving the voucher goes back for approval.`
            : `Copy of ${initial.typeName} ${initial.voucherNumber} - change what you need and Save as a new voucher.`}
        </Notice>
      )}
      <Box>
        <FieldGrid>
          <Field label="Branch" required><BranchSelect value={own} onChange={form.setOwn} list={branches.list} required disabled={!!editId} /></Field>
          {cfg.branch && (
            <Field label="To Branch" required><BranchSelect value={header.branchCode} onChange={setHeaderField('branchCode')} list={branches.list} required exclude={own} /></Field>
          )}
          <Field label="Division" required>
            <SelectBox options={DIVISION_OPTIONS} value={form.division} onValueChange={setHeaderField('division')} placeholder="Select" required={!form.division} disabled={!!editId} />
          </Field>
          <Field label="Voucher No." required><VoucherNoInput header={header} editId={editId} onChange={setHeaderField('voucherNumber')} /></Field>
          <Field label="Date" required><DateInput value={header.date} onValueChange={setHeaderField('date')} /></Field>
          <Field label="Curr"><SelectBox options={CURRENCIES} value={header.currency} onValueChange={form.setCurrency} /></Field>
          <Field label="Ex. Rate"><NumberInput readOnly={!form.foreign} value={header.roe} onValueChange={setHeaderField('roe')} /></Field>
          <Field label="Ref No"><Input data-allow-text value={header.refNo} onChange={(event) => setHeaderField('refNo')(event.target.value)} /></Field>
        </FieldGrid>
      </Box>
    </>
  );
}
