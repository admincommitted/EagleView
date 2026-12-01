import { Plus, X } from 'lucide-react';
import { Button, DateInput, Field, Input, SelectBox, fieldGridClass } from '@/components/ui';
import { Box, inr } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { ALL_DOCKETS } from '../hooks/useChargeLine';
import { BUTTON_CELL, ReadOnlyBox, RemoteCombo } from './formParts';

function ChargeOption({ charge }) {
  return (
    <div className="tw:normal-case">
      <b>{charge.name}</b>{' '}
      <span className="tw:text-[10px] tw:text-muted-foreground">{charge.sac ? 'SAC ' + charge.sac : ''}{charge.gstRate != null ? ' - GST ' + charge.gstRate + '%' : ''}{charge.master ? '' : ' - from charge list'}</span>
    </div>
  );
}

function DocketOfLine({ desk }) {
  const { head, kindId, chargeLine } = desk;
  const { line, setLineField, editIndex } = chargeLine;
  if (kindId === 'reimbursable' || kindId === 'can') {
    return (
      <>
        <Field label="Receipt No"><Input data-allow-text value={line.receiptNo} onChange={(event) => setLineField('receiptNo', event.target.value)} placeholder="RECEIPT NO" /></Field>
        <Field label="Receipt Date"><DateInput value={line.receiptDate} onValueChange={(value) => setLineField('receiptDate', value)} /></Field>
      </>
    );
  }
  if (head.bulk) {
    const options = [...(editIndex < 0 ? [{ value: ALL_DOCKETS, label: 'All ' + head.dockets.length + ' dockets (one line each)' }] : []), ...head.dockets];
    return (
      <Field label="Docket (line)" required>
        <SelectBox value={line.jobNo} onValueChange={(value) => setLineField('jobNo', value)} options={options} placeholder="Select" clearable clearLabel="Select" required={!line.jobNo} />
      </Field>
    );
  }
  return (
    <Field label="Docket (line)">
      <Input data-allow-text value={line.jobNo || head.jobNo} onChange={(event) => setLineField('jobNo', event.target.value.toUpperCase())} />
    </Field>
  );
}

// the charge being typed, on the field grid
export default function ChargeLineSection({ desk }) {
  const { kind, meta, calc, lineCalc, isVoid, chargeLine } = desk;
  const { line, setLineField, editIndex, addLine } = chargeLine;
  const addOnEnter = (event) => event.key === 'Enter' && addLine();
  const currencies = meta ? meta.currencies.filter((currency) => currency.code !== 'INR').map((currency) => currency.code) : [];
  const gstSplit = lineCalc ? `${lineCalc.igstPct} / ${lineCalc.cgstPct} / ${lineCalc.sgstPct}` : calc.gstOn ? (calc.intra ? 'C + S' : 'IGST') : 'No GST';

  return (
    <Box pad={8} title={editIndex >= 0 ? 'Charge (editing line ' + (editIndex + 1) + ')' : 'Charge'} bodyClassName={fieldGridClass()}>
      <Field label="Charge" required>
        <RemoteCombo value={line.charge} required minChars={1} placeholder="CHARGE" onText={(text) => setLineField('charge', text)} onPick={chargeLine.pickCharge}
          search={accountsApi.gstInvoiceCharges} getValue={(charge) => charge.name} renderOption={(charge) => <ChargeOption charge={charge} />} />
      </Field>
      <Field label="SAC"><Input data-allow-text value={line.sac} onChange={(event) => setLineField('sac', event.target.value)} placeholder="SAC" /></Field>
      <Field label="Currency"><SelectBox value={line.currency} onValueChange={chargeLine.setLineCurrency} options={['INR', ...currencies]} /></Field>
      <Field label="Ex.Rate"><Input readOnly={line.currency === 'INR'} value={line.exRate} onChange={(event) => setLineField('exRate', event.target.value)} /></Field>
      <Field label="Rate" required><Input required={!line.rate} value={line.rate} onChange={(event) => setLineField('rate', event.target.value)} placeholder="RATE" onKeyDown={addOnEnter} /></Field>
      <Field label="Unit"><Input data-allow-text value={line.unit} onChange={(event) => setLineField('unit', event.target.value.toUpperCase())} placeholder="UNIT" /></Field>
      <Field label="Qty"><Input value={line.qty} onChange={(event) => setLineField('qty', event.target.value)} onKeyDown={addOnEnter} /></Field>
      <Field label="Discount"><Input value={line.discount} onChange={(event) => setLineField('discount', event.target.value)} /></Field>
      <Field label="GST %"><Input readOnly={!kind.gst} value={kind.gst ? line.gstRate : 0} onChange={(event) => setLineField('gstRate', event.target.value)} /></Field>
      <Field label="INR Amount"><ReadOnlyBox value={lineCalc ? inr(lineCalc.inrAmount) : ''} placeholder="INR" className="tw:font-bold" /></Field>

      <Field label="Container No"><Input data-allow-text value={line.containerNo} onChange={(event) => setLineField('containerNo', event.target.value.toUpperCase())} placeholder="CONTAINER" /></Field>
      <DocketOfLine desk={desk} />
      <Field label="Narration" span={2}><Input data-allow-text value={line.narration} onChange={(event) => setLineField('narration', event.target.value)} placeholder="Narration" onKeyDown={addOnEnter} /></Field>
      <Field label="IGST / CGST / SGST %"><ReadOnlyBox value={gstSplit} /></Field>
      <div className={BUTTON_CELL}>
        <Button variant="default" size="lg" onClick={addLine} disabled={isVoid}><Plus /> {editIndex >= 0 ? 'Update' : 'Add'}</Button>
        {editIndex >= 0 && <Button size="lg" aria-label="Stop editing" onClick={chargeLine.resetLine}><X /></Button>}
      </div>
    </Box>
  );
}
