// Remittance (On Account) the way iCAFFE has it: the remittance's boxes (Inward / Outward, the party, currency and
// rate, the bank, forex gain/loss, bank charges, TDS), one invoice line with "+ Add", the grid of the invoices, the
// locked totals in FC and rupees, then the narration. The search sits on top; a voucher clicked there opens below.
import { useEffect, useState } from 'react';
import { Eye, FileText, Pencil, Plus, Printer, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, Checkbox, Input, Modal, SelectBox } from '@/components/ui';
import { ActionBar, Badge, Box, Btn, Field, Grid, Money, PostingTable, fmtDate, inr, statusTone } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { AttachDocs, ExcelButtons } from '../../extras';
import { editColumns } from '../../VoucherDeskParts/sections/editColumns';
import { blankOf, isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import { num, round2 } from '../../VoucherEntryParts/voucherEntryBoxes';
import { downloadWord, printVouchers } from '../../VoucherEntryParts/entryPrints';
import { AuditTrailWindow, BOX_GRID, BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { CLOSING_BOXES, HEADER_BOXES, LINE_BOXES, OUTWARD, SEARCH_BOXES } from '../remittanceBoxes';

const SEARCH_LIMIT = 500;
const fc = (value) => (num(value) ? num(value).toFixed(2) : '');
const rupees = (value) => (num(value) ? inr(value) : '');
const Shown = ({ id, label, value }) => (
  <Field label={label}><Input id={id} readOnly tabIndex={-1} className="tw:bg-muted tw:text-right tw:font-bold" value={value} /></Field>
);

/** The search on top: its boxes, Search / Clear, Select For Print and the remittances found (a click opens one). */
export function RemittanceSearch({ look, onOpen, activeId, refreshKey }) {
  const blank = () => blankOf(SEARCH_BOXES);
  const [filters, setFilters] = useState(blank);
  const [rows, setRows] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ticked, setTicked] = useState({});
  const tickedIds = (rows || []).filter((row) => ticked[row.id]).map((row) => row.id);
  const run = async () => {
    setIsBusy(true); setMessage('');
    try {
      setRows(await accountsApi.remittanceOnAccountSearch(Object.fromEntries(Object.entries(filters).filter(([, value]) => !isBlank(value)))));
    } catch (error) {
      setRows([]); setMessage(errorMessage(error));
    }
    setIsBusy(false);
  };
  // a remittance saved, changed or deleted below: a list that is on the screen is read again
  useEffect(() => { if (refreshKey && rows) run(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => { setFilters(blank()); setRows(null); setMessage(''); setTicked({}); };
  const withTicked = async (output) => {
    setMessage('');
    try {
      output(await Promise.all(tickedIds.map((id) => accountsApi.voucherDeskVoucher(id))));
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  return (
    <Box title="Search Remittance (On Account)" className="tw:bg-card">
      <BoxGrid boxes={SEARCH_BOXES} idPrefix="rs" look={look} valueOf={(box) => filters[box.key]} onChange={(box, value) => setFilters((old) => ({ ...old, [box.key]: value }))} />
      <div className="tw:mt-2.5">
        <ActionBar note={message}>
          <Btn kind="primary" onClick={run} disabled={isBusy}><Search /> Search</Btn>
          <Btn kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={() => withTicked((vouchers) => { if (!printVouchers(vouchers)) setMessage('Allow pop-ups for this site to print'); })} disabled={!tickedIds.length}><Printer /> Print Selected{tickedIds.length ? ' (' + tickedIds.length + ')' : ''}</Btn>
          <Btn onClick={() => withTicked((vouchers) => downloadWord(vouchers, 'remittance_on_account'))} disabled={!tickedIds.length}><FileText /> Word Format</Btn>
          {rows && <span className="tw:ml-auto tw:text-entry tw:font-bold">{rows.length >= SEARCH_LIMIT ? 'First 500 vouchers - narrow the search to see the rest' : rows.length + ' vouchers'}</span>}
        </ActionBar>
      </div>
      {rows && (
        <div className="tw:mt-2.5">
          <Grid title="Voucher Details" maxHeight={260} rows={rows} rowKey={(row) => row.id} activeKey={activeId} onRow={(row) => onOpen(row.id)} empty="No remittance for this search"
            cols={[
              // a click on the tick does not open the voucher
              { label: 'Select For Print', w: 110, render: (row) => (
                <span onClick={(event) => event.stopPropagation()}>
                  <Checkbox id={'rp-' + row.id} aria-label={'Select ' + row.voucherNumber + ' for print'} checked={Boolean(ticked[row.id])} onCheckedChange={(checked) => setTicked((old) => ({ ...old, [row.id]: checked === true }))} />
                </span>
              ) },
              { label: 'Voucher No.', render: (row) => <b className="tw:text-head">{row.voucherNumber}</b> },
              { label: 'Voucher Dt', render: (row) => fmtDate(row.date) },
              { label: 'Remittance', render: (row) => row.direction },
              { label: 'Party Name', wrap: true, render: (row) => row.partyName },
              { label: 'Curr', render: (row) => row.currency },
              { label: 'Ex. Rt.', right: true, render: (row) => row.exRate },
              { label: 'Rem. Amount (FC)', right: true, render: (row) => fc(row.remAmountFc) },
              { label: 'Amount (INR)', right: true, render: (row) => <Money v={row.amount} /> },
              { label: 'Bill No', wrap: true, render: (row) => row.bills },
              { label: 'Status', render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge> },
            ]} />
        </div>
      )}
    </Box>
  );
}

export function RemittanceOnAccountScreen({ form }) {
  const { header, line, loaded, totals, look, owed } = form;
  const isOutward = header.direction === OUTWARD;
  const lineGain = line.voucherId ? form.lineGainLoss(line) : 0;
  const shown = {
    voucherNumber: loaded ? loaded.voucherNumber : '*******', partyFc: fc(owed.partyFc), partyInr: rupees(owed.partyInr), remInr: rupees(totals.remInr), gainLoss: totals.gainLoss ? inr(Math.abs(totals.gainLoss)) + (totals.gainLoss > 0 ? ' Gain' : ' Loss') : '',
    chargeInr: rupees(totals.chargeInr), tdsOnInr: rupees(totals.tdsOnInr), tdsFc: fc(totals.tdsFc), tdsInr: rupees(totals.tdsInr),
  };
  const shownLine = {
    billDate: fmtDate(line.billDate), currency: line.currency, billRate: line.billRate, billFc: fc(line.billFc), billInr: rupees(line.billInr), openFc: fc(line.openFc), openInr: rupees(line.openInr),
    tdsInr: rupees(round2(num(line.tdsFc) * num(line.billRate))), paidInr: rupees(round2(num(line.paidFc) * num(line.billRate))), gainLoss: lineGain ? inr(Math.abs(lineGain)) + (lineGain > 0 ? ' Gain' : ' Loss') : '',
  };
  // the Bill No box offers the party's open invoices in a foreign currency; the one being edited stays in the list
  const billChoices = [...owed.bills, ...(line.voucherId && !owed.bills.some((bill) => String(bill.voucherId) === String(line.voucherId)) ? [line] : [])]
    .map((bill) => ({ value: bill.voucherId, label: [bill.billNo, fmtDate(bill.billDate), bill.currency + ' ' + num(bill.openFc).toFixed(2)].join(' | ') }));
  const special = (box) => (box.type === 'bill'
    ? <SelectBox id="rl-voucherId" options={billChoices} value={line.voucherId || ''} onValueChange={form.pickBill} placeholder={header.partyLedgerId ? 'Select' : 'Select the party first'} disabled={!header.partyLedgerId} clearable clearLabel="Select" />
    : null);
  const lockedHeader = { branch: Boolean(loaded && header.branch), direction: Boolean(loaded) };
  const gainOf = (entry) => { const gain = form.lineGainLoss(entry); return gain ? inr(Math.abs(gain)) + (gain > 0 ? ' Gain' : ' Loss') : ''; };
  const totalBoxes = [
    ['settledFc', 'Settled (FC)', fc(totals.settledFc)], ['settledInr', isOutward ? 'Settled Dr (INR)' : 'Settled Cr (INR)', rupees(totals.settledInr)], ['forexGain', 'Forex Gain', rupees(totals.forexGain)], ['forexLoss', 'Forex Loss', rupees(totals.forexLoss)],
    ['tdsOnInvoicesFc', 'TDS on Invoices (FC)', fc(totals.tdsOnInvoicesFc)], ['tdsOnInvoicesInr', 'TDS on Invoices (INR)', rupees(totals.tdsOnInvoicesInr)], ['paidOnInvoicesFc', 'Paid on Invoices (FC)', fc(totals.paidOnInvoicesFc)],
    ['paidOnInvoicesInr', 'Paid on Invoices (INR)', rupees(totals.paidOnInvoicesInr)],
  ];
  return (
    <Box title="Remittance (On Account)" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <BoxGrid boxes={HEADER_BOXES} idPrefix="re" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} shownOf={(box) => shown[box.key]} lockedOf={(box) => Boolean(lockedHeader[box.key])} />
        <Box className="tw:bg-card" pad={8}>
          <BoxGrid boxes={LINE_BOXES} idPrefix="rl" look={look} valueOf={(box) => line[box.key]} onChange={(box, value) => form.setLineBox(box.key, value)} shownOf={(box) => shownLine[box.key]} special={special} />
          <div className="tw:mt-3 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <Btn kind="primary" onClick={form.add}><Plus /> Add</Btn>
            <Btn kind="primary" onClick={form.submit} disabled={form.editAt < 0}><Pencil /> Submit</Btn>
            <ExcelButtons onFile={form.readSheet} onSample={form.downloadSample} />
          </div>
        </Box>
        <Grid title="Invoices" maxHeight={240} empty="Pick a Bill No above, then + Add - or leave the remittance on account" rows={form.lines}
          cols={[
            ...editColumns({ onEdit: (entry, index) => form.editLine(index), onDelete: (entry, index) => form.removeLine(index) }),
            { label: 'Bill No', render: (entry) => <b>{entry.billNo}</b> }, { label: 'Bill Dt', render: (entry) => fmtDate(entry.billDate) }, { label: 'Curr', render: (entry) => entry.currency },
            { label: 'Ex.Rt', right: true, render: (entry) => entry.billRate }, { label: 'Bill Amt (FC)', right: true, render: (entry) => fc(entry.billFc) }, { label: 'R/P (FC)', right: true, render: (entry) => fc(entry.openFc) },
            { label: 'TDS (FC)', right: true, render: (entry) => fc(entry.tdsFc) }, { label: 'Paid (FC)', right: true, render: (entry) => fc(entry.paidFc) },
            { label: 'Paid (INR)', right: true, render: (entry) => rupees(round2(num(entry.paidFc) * num(entry.billRate))) }, { label: 'Gain / Loss', right: true, render: gainOf }, { label: 'Docket No', render: (entry) => entry.docketNo },
          ]} />
        <div className={BOX_GRID}>
          {totalBoxes.map(([key, label, value]) => <Shown key={key} id={'rt-' + key} label={label} value={value} />)}
        </div>
        <table className="tw:w-full tw:max-w-[560px] tw:border-collapse tw:text-entry">
          <thead><tr>{['Bank & Party', 'FC', 'INR'].map((heading) => <th key={heading} className="tw:border-b tw:border-border tw:px-2 tw:py-1 tw:text-left tw:font-bold">{heading}</th>)}</tr></thead>
          <tbody>
            {[['Bank', totals.bankFc, totals.bankInr], ['Party', totals.partyFc, totals.partyInr], ['Adjustment against Party (on account)', totals.onAccountFc, totals.onAccountInr]].map(([name, amountFc, amountInr]) => (
              <tr key={name}><td className="tw:px-2 tw:py-0.5 tw:font-bold">{name}</td><td className="tw:px-2 tw:py-0.5">{fc(amountFc)}</td><td className="tw:px-2 tw:py-0.5">{rupees(amountInr)}</td></tr>
            ))}
          </tbody>
        </table>
        <BoxGrid boxes={CLOSING_BOXES} idPrefix="re" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} />
        <ActionBar note={form.message}>
          <Btn kind="save" onClick={form.save} disabled={Boolean(loaded) || form.isSaving}><Save /> Save</Btn>
          <Btn kind="save" onClick={form.save} disabled={!loaded || form.isSaving}><Pencil /> Modify</Btn>
          <Btn kind="danger" onClick={form.remove} disabled={!loaded}><Trash2 /> Delete</Btn>
          <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={form.print} disabled={!loaded}><Printer /> Print</Btn>
          <Btn onClick={form.showPreview}><Eye /> Preview Voucher</Btn>
          <Btn onClick={() => form.setWindowName('audit')} disabled={!loaded}>Audit Trail</Btn>
        </ActionBar>
        {loaded && (
          <div className="tw:text-[10.5px] tw:text-muted-foreground">
            {loaded.status} | Entered {loaded.createdByName ? 'by ' + loaded.createdByName + ' ' : ''}on {fmtDate(loaded.createdAt)}{loaded.modifiedBy ? ' | Modified by ' + loaded.modifiedBy + ' on ' + fmtDate(loaded.updatedAt) : ''}
            {loaded.rejectionReason ? ' | ' + loaded.rejectionReason : ''}
          </div>
        )}
        {loaded ? <AttachDocs voucherId={loaded.id} compact /> : <AttachDocs draftKey={form.draftKey} />}
      </div>
      {form.windowName === 'audit' && loaded && <AuditTrailWindow voucherId={loaded.id} onClose={() => form.setWindowName('')} />}
      {form.preview && (
        <Modal open onClose={() => form.setPreview(null)} width={760} title="Preview Voucher" footer={<Button onClick={() => form.setPreview(null)}>Close</Button>}>
          <PostingTable title="What Save will post" lines={form.preview.lines} />
        </Modal>
      )}
    </Box>
  );
}
