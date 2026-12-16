// Journal Voucher the way iCAFFE has it: Branch, Voucher No, Date, Curr and Ex. Rate on top, one line of boxes with
// Add / Submit, the grid of the lines, then the narration and the Dr. / Cr. totals. A voucher is saved only when the
// two totals are equal.
import { Pencil, Plus, Printer, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Input, SelectBox } from '@/components/ui';
import { ActionBar, Box, Btn, Field, Grid, Money, PartyNote, SuggestBox, fmtDate, inr } from '../../ui';
import { AttachDocs, ExcelButtons } from '../../extras';
import { Notice } from '../../VoucherDeskParts/sections/Notice';
import { editColumns } from '../../VoucherDeskParts/sections/editColumns';
import { isOn } from '../../MastersDeskParts/sections/MasterCrud';
import { AGAINST_REF, INR, JOURNAL_SCREEN, journalRupees, needsReference, num, round2 } from '../voucherEntryBoxes';
import { AuditTrailWindow, BOX_GRID, BoxGrid, GstRows, lockedGstHeads, withoutLockedGst } from './EntryParts';

export function JournalEntryScreen({ form }) {
  const { header, line, loaded, totals, look } = form;
  const rate = header.currency === INR ? 1 : num(header.exRate);
  const shown = { voucherNumber: loaded ? loaded.voucherNumber : '*******', rupees: num(line.amount) ? inr(round2(num(line.amount) * rate)) : '', stateCode: String(line.gstin || '').slice(0, 2) };
  const lockedLine = { referenceNo: !needsReference(line), billDate: !needsReference(line), billAmount: !needsReference(line) };
  // Reference No: picked from the account's open bills for Against Ref., typed for New Ref.; Address: the account's addresses
  const special = (box) => {
    if (box.type === 'address') {
      return <SelectBox id="vj-address" options={form.addresses} value={line.address || ''} onValueChange={(value) => form.setLineBox('address', value)} placeholder="Select" clearable clearLabel="Select" disabled={!form.addresses.length} />;
    }
    if (box.type !== 'reference') return null;
    if (line.referenceType !== AGAINST_REF) return <Input id="vj-referenceNo" data-allow-text="" maxLength={50} disabled={lockedLine.referenceNo} value={line.referenceNo || ''} onChange={(event) => form.setLineBox('referenceNo', event.target.value)} />;
    return (
      <SuggestBox
        id="vj-referenceNo" text={line.referenceNo || ''} onText={(typed) => form.setLineBox('referenceNo', typed.slice(0, 50))} items={form.bills} getKey={(bill) => bill.voucherId || bill.billNo}
        getLabel={(bill) => bill.billNo} getSub={(bill) => fmtDate(bill.date) + ' - due ' + inr(bill.pending)} onPick={form.pickBill} placeholder="Type the bill no"
      />
    );
  };
  // inside our own state a line carries SGST + CGST, outside it IGST
  const lockedGst = lockedGstHeads(form.ownStateCode, shown.stateCode);
  const gstBlock = withoutLockedGst(line, lockedGst);
  const setGst = (block) => form.setLine((old) => ({ ...old, ...Object.fromEntries(Object.entries(block).filter(([key]) => /^(sgst|cgst|igst)/.test(key))) }));

  return (
    <Box title={JOURNAL_SCREEN.title} className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        {loaded && loaded.isFromEarlierScreen && <Notice tone="info">This voucher was made on the earlier screen: its lines are shown as they were posted. Check them before Modify.</Notice>}
        <BoxGrid boxes={JOURNAL_SCREEN.header} idPrefix="vj" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)}
          shownOf={(box) => shown[box.key]} lockedOf={(box) => (box.key === 'branch' && Boolean(loaded && loaded.hasBranch)) || (box.key === 'exRate' && header.currency === INR)} />
        <Box className="tw:bg-card" pad={8}>
          <BoxGrid boxes={JOURNAL_SCREEN.line} idPrefix="vj" look={look} valueOf={(box) => line[box.key]} onChange={(box, value) => form.setLineBox(box.key, value)} shownOf={(box) => shown[box.key]}
            lockedOf={(box) => Boolean(lockedLine[box.key])} special={special} />
          <PartyNote b={form.party} />
          {isOn(line.isTds) && (
            <div className="tw:mt-3"><BoxGrid boxes={JOURNAL_SCREEN.tds} idPrefix="vj" look={look} valueOf={(box) => line[box.key]} onChange={(box, value) => form.setLineBox(box.key, value)} /></div>
          )}
          {isOn(line.isGst) && (
            <div className="tw:mt-3 tw:flex tw:flex-col tw:gap-2">
              <BoxGrid boxes={JOURNAL_SCREEN.gst} idPrefix="vj" look={look} valueOf={(box) => line[box.key]} onChange={(box, value) => form.setLineBox(box.key, value)} shownOf={(box) => shown[box.key]} />
              <GstRows idPrefix="vg" block={gstBlock} ledgers={look.ledger} base={num(line.amount)} locked={lockedGst} onChange={setGst} />
            </div>
          )}
          <div className="tw:mt-3 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <Btn kind="primary" onClick={form.add}><Plus /> Add</Btn>
            <Btn kind="primary" onClick={form.submit} disabled={form.editAt < 0}><Pencil /> Submit</Btn>
            <ExcelButtons onFile={form.readSheet} onSample={form.downloadSample} />
          </div>
        </Box>
        <Grid title="Accounts Information" maxHeight={260} empty="Enter a line above, then Add" rows={form.entries}
          cols={[
            ...editColumns({ onEdit: (entry, index) => form.editEntry(index), onDelete: (entry, index) => form.removeEntry(index) }),
            { label: 'PARTY', wrap: true, render: (entry) => <b>{form.ledgerName(entry.ledgerId)}</b> },
            { label: 'Debit', right: true, render: (entry) => (entry.dc === 'Dr' ? <Money v={journalRupees(header, entry)} side="Dr" /> : '') },
            { label: 'Credit', right: true, render: (entry) => (entry.dc === 'Cr' ? <Money v={journalRupees(header, entry)} side="Cr" /> : '') },
            { label: 'Reference type', render: (entry) => entry.referenceType },
            { label: 'Reference No', render: (entry) => entry.referenceNo },
            { label: 'Docket No', render: (entry) => entry.docketNo },
            { label: 'Cost Center', render: (entry) => form.costCentreName(entry.costCentreId) },
            { label: 'Narration', wrap: true, render: (entry) => entry.narration },
          ]} />
        <div className={BOX_GRID}>
          <Field label="Narration" required span={2}><Input id="vj-voucherNarration" data-allow-text="" maxLength={500} value={header.narration || ''} onChange={(event) => form.setHeaderBox('narration', event.target.value)} /></Field>
          <Field label="Print" required><SelectBox id="vj-printOption" options={JOURNAL_SCREEN.closing[1].options} value={header.printOption} onValueChange={(value) => form.setHeaderBox('printOption', value)} /></Field>
          <div className="tw:grid tw:grid-cols-2 tw:gap-3">
            <Field label="Dr."><Input id="vj-dr" readOnly tabIndex={-1} className="tw:bg-muted tw:text-right tw:font-bold" value={inr(totals.dr)} /></Field>
            <Field label="Cr."><Input id="vj-cr" readOnly tabIndex={-1} className="tw:bg-muted tw:text-right tw:font-bold" value={inr(totals.cr)} /></Field>
          </div>
        </div>
        <ActionBar note={form.message}>
          <Btn kind="save" onClick={form.save} disabled={Boolean(loaded) || form.isSaving}><Save /> Save</Btn>
          <Btn kind="save" onClick={form.save} disabled={!loaded || form.isSaving}><Pencil /> Modify</Btn>
          <Btn kind="danger" onClick={form.remove} disabled={!loaded}><Trash2 /> Delete</Btn>
          <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={form.print} disabled={!loaded}><Printer /> Print</Btn>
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
    </Box>
  );
}
