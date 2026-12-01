import { ClipboardList, Layers, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, Field, FieldGrid, Input, SelectBox, gridSpan } from '@/components/ui';
import { fmtDate, inr } from '../../ui';
import { FOREIGN_POS, docketInrTotal } from '../gstMath';
import { BUTTON_CELL, ReadOnlyBox, RoundOffSelect } from './formParts';

function BulkDocketChips({ desk }) {
  const { head, lines, bulk } = desk;
  return (
    <div className={cn(gridSpan(5), 'tw:flex tw:flex-wrap tw:items-center tw:gap-x-3.5 tw:gap-y-1 tw:pt-2')}>
      {head.dockets.map((docketNo) => (
        <span key={docketNo} className="tw:inline-flex tw:items-center tw:gap-1.5 tw:rounded-md tw:border tw:border-border tw:bg-background tw:px-1.5 tw:py-0.5 tw:text-[11px]">
          <b>{docketNo}</b>
          <Button variant="link" size="sm" className="tw:h-auto tw:text-[10.5px]" title="Provisional sheet of this docket" onClick={() => desk.openProvisional(docketNo)}>sheet</Button>
          <span className="tw:text-[10.5px] tw:text-muted-foreground">{inr(docketInrTotal(lines, docketNo))}</span>
          <Button variant="ghost" size="icon-sm" className="tw:size-4 tw:text-destructive" aria-label={'Remove ' + docketNo} onClick={() => bulk.removeDocket(docketNo)}><X className="tw:size-3" /></Button>
        </span>
      ))}
      <Button variant="ghost" onClick={() => desk.setPanel('dockets')}><Layers /> Choose dockets ({head.dockets.length})</Button>
    </div>
  );
}

function PreviousInvoiceFields({ desk }) {
  const { head, setField, meta } = desk;
  return (
    <>
      <Field label="Previous Invoice No." required={!head.withOut}>
        <Input data-allow-text required={!head.withOut && !head.prevInvoiceNo} disabled={head.withOut} value={head.prevInvoiceNo}
          onChange={(event) => setField('prevInvoiceNo', event.target.value.toUpperCase())} onBlur={desk.findPreviousInvoice} placeholder="PREVIOUS INVOICE NO" />
      </Field>
      <Field label="Date"><ReadOnlyBox value={fmtDate(head.prevInvoiceDate)} /></Field>
      <Field label="Reason To Issue" required>
        <SelectBox value={head.reason} onValueChange={(value) => setField('reason', value)} options={meta ? meta.reasons : []} placeholder="SELECT" clearable clearLabel="SELECT" required={!head.reason} />
      </Field>
    </>
  );
}

function ShipmentFields({ desk }) {
  const { head, setField, job } = desk;
  return (
    <>
      <Field label="MAWB / MBL"><Input data-allow-text value={head.mawbNo} onChange={(event) => setField('mawbNo', event.target.value.toUpperCase())} /></Field>
      <Field label="HAWB / HBL"><Input data-allow-text value={head.hawbNo} onChange={(event) => setField('hawbNo', event.target.value.toUpperCase())} /></Field>
      <div className={cn(BUTTON_CELL, gridSpan(2))}>
        <Button variant="ghost" onClick={desk.showExpenses} disabled={!head.jobNo}><Search /> Show Expense</Button>
        <Button variant="ghost" onClick={() => desk.openProvisional(head.jobNo)} disabled={!head.jobNo}><ClipboardList /> Provisional Sheet</Button>
        {job && <span className="tw:pb-1 tw:text-[11px] tw:text-muted-foreground">{[job.dir, job.mode, job.sbBe ? (job.dir === 'Export' ? 'SB ' : 'BE ') + job.sbBe : ''].filter(Boolean).join(' - ')}</span>}
      </div>
    </>
  );
}

function CheckCell({ label, checked, onCheckedChange, disabled }) {
  return (
    <Field label={label}>
      <Checkbox checked={!!checked} disabled={disabled} onCheckedChange={(value) => onCheckedChange(value === true)} />
    </Field>
  );
}

// options + docket / previous invoice / bulk dockets, a line of the field grid under the header
export default function InvoiceOptionsStrip({ desk }) {
  const { head, setField, kind, kindId, bulk } = desk;
  return (
    <FieldGrid className="tw:mt-1.5 tw:border-t tw:border-dashed tw:border-border tw:pt-1.5">
      <CheckCell label="GST Exempted" checked={head.gstExempt} onCheckedChange={(value) => setField('gstExempt', value)} disabled={!kind.gst} />
      <CheckCell label="Hide Ex.Rate" checked={head.hideExRate} onCheckedChange={(value) => setField('hideExRate', value)} />
      <CheckCell label="RCM" checked={head.rcm} onCheckedChange={(value) => setField('rcm', value)} disabled={!kind.gst} />
      {!kind.againstBill && <CheckCell label="Bulk Invoice" checked={head.bulk} onCheckedChange={bulk.setBulk} />}
      {kind.againstBill && <CheckCell label="WithOut prev. invoice" checked={head.withOut} onCheckedChange={(value) => setField('withOut', value)} />}
      {(kindId === 'overseas' || head.pos === FOREIGN_POS) && (
        <Field label="Round Off"><RoundOffSelect head={head} setField={setField} /></Field>
      )}
      {head.bulk ? <BulkDocketChips desk={desk} /> : kind.againstBill ? <PreviousInvoiceFields desk={desk} /> : <ShipmentFields desk={desk} />}
    </FieldGrid>
  );
}
