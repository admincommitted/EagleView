import { Plus } from 'lucide-react';
import { Checkbox, DateInput, Field, FieldGrid, Input, NumberInput, SelectBox, gridSpan } from '@/components/ui';
import { cn } from '@/lib/utils';
import { Box, Btn, LedgerPicker, inr } from '../../ui';
import { ExcelButtons } from '../../extras';
import { num } from '../amounts';
import { DR_CR } from '../voucherConfig';

const GST_RATE_OPTIONS = ['5', '12', '18', '28'].map((rate) => ({ value: rate, label: rate + '%' }));
const GST_KIND_OPTIONS = [{ value: 'input', label: 'Input (purchase)' }, { value: 'output', label: 'Output (sale)' }];
const GST_PLACE_OPTIONS = [{ value: 'intra', label: 'Same state (CGST + SGST)' }, { value: 'inter', label: 'Other state (IGST)' }];

const textInput = (value, onChange, extra) => <Input data-allow-text value={value} onChange={(event) => onChange(event.target.value)} {...extra} />;

// these render straight into the line's field grid
function TdsFields({ form }) {
  const { line, look } = form;
  const nature = form.tdsNature(line.tdsNatureId);
  return (
    <>
      <Field label="TDS Section" required>
        <SelectBox placeholder="Select" required={!line.tdsNatureId} value={line.tdsNatureId} onValueChange={(value) => form.setTds({ tdsNatureId: value })}
          options={look.tds.map((item) => ({ value: item.id, label: `${item.section} - ${item.name} (${item.rate}%)` }))} />
      </Field>
      <Field label="TDS On Amount" required>
        <NumberInput align="right" required={!num(line.tdsBase)} value={line.tdsBase} onValueChange={(value) => form.setTds({ tdsBase: value })} />
      </Field>
      <Field label="Rate"><Input readOnly className="tw:text-right" value={nature ? nature.rate + '%' : ''} /></Field>
    </>
  );
}

function GstFields({ form }) {
  const { line, setLineField } = form;
  const madeLines = form.gstPreview.map(([kind, amount]) => kind.toUpperCase() + ' ' + inr(form.foreign ? amount * num(form.header.roe) : amount)).join(' + ');
  return (
    <>
      <Field label="GST %"><SelectBox options={GST_RATE_OPTIONS} value={line.gstRate} onValueChange={setLineField('gstRate')} /></Field>
      <Field label="Input / Output"><SelectBox options={GST_KIND_OPTIONS} value={line.gstKind} onValueChange={setLineField('gstKind')} /></Field>
      <Field label="Place Of Supply"><SelectBox options={GST_PLACE_OPTIONS} value={line.gstPlace} onValueChange={setLineField('gstPlace')} /></Field>
      <Field label="SAC">{textInput(line.sac, setLineField('sac'))}</Field>
      <Field label="GST Lines Made"><Input readOnly className="tw:text-right" value={madeLines} /></Field>
    </>
  );
}

// Ref date / amount, IS TDS (section + the amount it is on; the line posts to TDS Payable) and IS GST
function LineExtras({ form }) {
  const { line, setLineField } = form;
  const neitherTicked = !line.isTds && !line.isGst;
  return (
    <>
      <Field label="Ref Date"><DateInput value={line.refDate} onValueChange={setLineField('refDate')} /></Field>
      <Field label="Ref Amount"><NumberInput align="right" value={line.refAmt} onValueChange={setLineField('refAmt')} /></Field>
      <Field label="IS TDS" note={neitherTicked ? 'Tick for a TDS line (section and the amount it is on)' : undefined}>
        <Checkbox checked={!!line.isTds} onCheckedChange={(value) => form.toggleTds(value === true)} />
      </Field>
      <Field label="IS GST" note={neitherTicked ? 'Tick to add the GST lines for this amount' : undefined}>
        <Checkbox checked={!!line.isGst} onCheckedChange={(value) => form.toggleGst(value === true)} />
      </Field>
      {line.isTds && <TdsFields form={form} />}
      {line.isGst && <GstFields form={form} />}
    </>
  );
}

// the Account - Amount - Dr/Cr strip with Add
export function LineEntryBox({ form, cfg }) {
  const { line, setLineField, header, foreign, balance } = form;
  const addOnEnter = (event) => event.key === 'Enter' && form.add();
  const inrAmount = foreign ? num(line.amount) * num(header.roe) : num(line.amount);
  return (
    <Box>
      <FieldGrid>
        <Field label="Account Name" required note={balance ? `Balance ${inr(balance.balance)} ${balance.side}${balance.groupName ? ' - ' + balance.groupName : ''}` : undefined}>
          <LedgerPicker id="jl" list={form.ledgerList} value={line.ledgerId} onChange={setLineField('ledgerId')} mandatory placeholder={cfg.banksOnly ? 'Bank / cash' : 'Party / ledger'} />
        </Field>
        <Field label={foreign ? 'Amount (' + header.currency + ')' : 'Amount'} required note={foreign && num(line.amount) ? 'INR ' + inr(inrAmount) : undefined}>
          <NumberInput align="right" className="tw:font-extrabold" required={!num(line.amount)} value={line.amount} onValueChange={setLineField('amount')} onKeyDown={addOnEnter} />
        </Field>
        <Field label="INR Amount"><Input readOnly className="tw:text-right" value={inr(inrAmount)} /></Field>
        <Field label="Dr/Cr">
          <SelectBox options={DR_CR} value={line.dc} onValueChange={setLineField('dc')} className={cn('tw:font-extrabold', line.dc === 'Dr' ? 'tw:text-destructive' : 'tw:text-success')} />
        </Field>
        <Field label="Ref No">{textInput(line.refNo, setLineField('refNo'))}</Field>
        <Field label="Docket No">{textInput(line.jobNo, setLineField('jobNo'))}</Field>
        <Field label="Cost Center">
          <SelectBox options={form.look.cc.map((centre) => ({ value: centre.id, label: centre.name }))} value={line.costCentreId} onValueChange={setLineField('costCentreId')} placeholder="Select" clearable clearLabel="Select" />
        </Field>
        {!cfg.banksOnly && <LineExtras form={form} />}
        <Field label="Line Narration" span={2}>{textInput(line.remarks, setLineField('remarks'), { onKeyDown: addOnEnter })}</Field>
        <div className={cn('tw:flex tw:min-w-0 tw:flex-wrap tw:items-end tw:gap-2 tw:pt-2', gridSpan(2))}>
          <ExcelButtons onFile={form.readXl} onSample={form.downloadSample} />
          <Btn kind="primary" onClick={form.add}><Plus size={13} /> {form.editAt >= 0 ? 'Update' : 'Add'}</Btn>
        </div>
      </FieldGrid>
    </Box>
  );
}
