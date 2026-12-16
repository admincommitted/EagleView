// Remittance (Clubbing & Posting) the way iCAFFE has it, three steps down one page: 1. the invoices of a tie-up agent
// are ticked and clubbed under a Remittance No; 2. the remittance of the net amount is posted; 3. the banker's papers
// are printed. The query on top lists the remittances; a click opens one in all three steps.
import { useEffect, useState } from 'react';
import { Eye, Layers, Pencil, Printer, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, Checkbox, Modal, NumberInput } from '@/components/ui';
import { ActionBar, Badge, Box, Btn, Grid, Money, PostingTable, fmtDate, inr } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { AttachDocs } from '../../extras';
import { blankOf, isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import { num, round2 } from '../../VoucherEntryParts/voucherEntryBoxes';
import { AuditTrailWindow, BoxGrid, GstRows } from '../../VoucherEntryParts/sections/EntryParts';
import {
  BANKER_BOXES, CLUB_BOXES, CLUB_PARTY_BOXES, PAYABLE, POSTING_BOXES, POSTING_CLOSING_BOXES, QUERY_BOXES, TDS_PAYABLE_BOXES, TDS_RECEIVABLE_BOXES,
} from '../clubbingBoxes';

const LIST_LIMIT = 500;
const fc = (value) => (num(value) ? num(value).toFixed(2) : '');
const rupees = (value) => (num(value) ? inr(value) : '');

/** The query on top: its boxes, Query / Clear and the remittances found (a click opens one). */
export function ClubbingQuery({ look, onOpen, activeId, refreshKey }) {
  const blank = () => blankOf(QUERY_BOXES);
  const [filters, setFilters] = useState(blank);
  const [rows, setRows] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const run = async () => {
    setIsBusy(true); setMessage('');
    try {
      setRows(await accountsApi.remittanceClubbingSearch(Object.fromEntries(Object.entries(filters).filter(([, value]) => !isBlank(value)))));
    } catch (error) {
      setRows([]); setMessage(errorMessage(error));
    }
    setIsBusy(false);
  };
  // a remittance clubbed, posted, changed or deleted below: a list that is on the screen is read again
  useEffect(() => { if (refreshKey && rows) run(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => { setFilters(blank()); setRows(null); setMessage(''); };
  return (
    <Box title="Query Remittance (Clubbing & Posting)" className="tw:bg-card">
      <BoxGrid boxes={QUERY_BOXES} idPrefix="cq" look={look} valueOf={(box) => filters[box.key]} onChange={(box, value) => setFilters((old) => ({ ...old, [box.key]: value }))} />
      <div className="tw:mt-2.5">
        <ActionBar note={message}>
          <Btn kind="primary" onClick={run} disabled={isBusy}><Search /> Query</Btn>
          <Btn kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>
          {rows && <span className="tw:ml-auto tw:text-entry tw:font-bold">{rows.length >= LIST_LIMIT ? 'First 500 remittances - narrow the query to see the rest' : rows.length + ' remittances'}</span>}
        </ActionBar>
      </div>
      {rows && (
        <div className="tw:mt-2.5">
          <Grid title="Remittances" maxHeight={220} rows={rows} rowKey={(row) => row.id} activeKey={activeId} onRow={(row) => onOpen(row.id)} empty="No remittance for this query"
            cols={[
              { label: 'Remittance No', render: (row) => <b className="tw:text-head">{row.remittanceNo}</b> },
              { label: 'Date', render: (row) => fmtDate(row.date) },
              { label: 'Tie Up Agent', wrap: true, render: (row) => row.partyName },
              { label: 'Curr', render: (row) => row.currency },
              { label: 'FC Amt', right: true, render: (row) => fc(row.fcAmount) },
              { label: 'Total (INR)', right: true, render: (row) => <Money v={row.total} /> },
              { label: 'Voucher No', render: (row) => row.voucherNumber || '' },
              { label: 'Voucher Dt', render: (row) => (row.voucherDate ? fmtDate(row.voucherDate) : '') },
              { label: 'Status', render: (row) => <Badge tone={row.voucherId ? 'ok' : 'warn'}>{row.voucherId ? 'Posted' : 'Clubbed'}</Badge> },
            ]} />
        </div>
      )}
    </Box>
  );
}

const gainWords = (gainLoss) => (gainLoss ? inr(Math.abs(gainLoss)) + (gainLoss > 0 ? ' Gain' : ' Loss') : '');

export function RemittanceClubbingScreen({ form }) {
  const { club, header, posting, totals, look, isPosted } = form;
  const [isAuditOpen, setIsAuditOpen] = useState(false);
  const shownClub = {
    remittanceNo: club ? club.remittanceNo : '*******', receivableFc: fc(totals.receivableFc), tdsReceivableFc: fc(totals.tdsReceivableFc), tdsReceivableInr: rupees(totals.tdsReceivableInr), payableFc: fc(totals.payableFc),
    tdsPayableFc: fc(totals.tdsPayableFc), tdsPayableInr: rupees(totals.tdsPayableInr), debitAmount: rupees(totals.debitAmount), creditAmount: rupees(totals.creditAmount), totalDeduction: fc(totals.totalDeduction),
    fcAmount: totals.fcAmount ? totals.fcAmount.toFixed(2) + ' (' + totals.direction + ')' : '', total: totals.total ? inr(totals.total) : '',
  };
  const shownPosting = {
    voucherNumber: isPosted ? club.voucherNumber : '*******', currency: totals.currency, invoiceInr: rupees(totals.invoiceInr), invoiceFc: fc(totals.invoiceFc), remittedInr: rupees(totals.remittedInr),
    gainLoss: gainWords(totals.gainLoss), chargeInr: rupees(totals.chargeInr),
  };
  const shownTds = (amountFc, amountInr) => ({ amountFc: fc(amountFc), amountInr: rupees(amountInr) });
  // the agent and the branch of a clubbing stay as they were clubbed; a posted clubbing is not changed at all
  const lockedClub = (box) => isPosted || (Boolean(club) && ['partyLedgerId', 'creditorLedgerId', 'branch'].includes(box.key));
  const chargeInr = round2(num(posting.bankChargeFc) * num(posting.exRate));
  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <Box title="1. Club Invoices" className="tw:bg-card">
        <div className="tw:flex tw:flex-col tw:gap-2.5">
          <BoxGrid boxes={CLUB_PARTY_BOXES} idPrefix="cl" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} lockedOf={lockedClub} />
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <Btn kind="primary" onClick={form.runQuery} disabled={isPosted}><Search /> Query</Btn>
            <span className="tw:text-entry tw:text-muted-foreground">Tick the invoices to club; the TDS on an invoice is typed in its own currency.</span>
          </div>
          <Grid title="Invoices of the Agent" maxHeight={260} rows={form.invoices} rowKey={(bill) => bill.voucherId} empty="Select the Party, then Query - its open foreign-currency invoices come here"
            cols={[
              { label: 'Club', w: 60, render: (bill) => (
                <Checkbox id={'ct-' + bill.voucherId} aria-label={'Club ' + bill.billNo} disabled={isPosted} checked={Boolean(form.ticked[bill.voucherId])} onCheckedChange={(checked) => form.tick(bill.voucherId, checked === true)} />
              ) },
              { label: 'Receivable / Payable', render: (bill) => (bill.side === PAYABLE ? 'Payable' : 'Receivable') },
              { label: 'Invoice No', render: (bill) => <b>{bill.billNo}</b> }, { label: 'Invoice Dt', render: (bill) => fmtDate(bill.billDate) }, { label: 'Docket No', render: (bill) => bill.docketNo },
              { label: 'Curr', render: (bill) => bill.currency }, { label: 'Ex.Rt', right: true, render: (bill) => bill.billRate }, { label: 'Invoice Amt (FC)', right: true, render: (bill) => fc(bill.billFc) },
              { label: 'Open (FC)', right: true, render: (bill) => fc(bill.openFc) }, { label: 'Open (INR)', right: true, render: (bill) => rupees(round2(num(bill.openFc) * num(bill.billRate))) },
              { label: 'TDS (FC)', w: 110, render: (bill) => (
                <NumberInput id={'cd-' + bill.voucherId} aria-label={'TDS of ' + bill.billNo} align="right" decimals={2} disabled={isPosted || !form.ticked[bill.voucherId]} value={form.tds[bill.voucherId] ?? ''} onValueChange={(value) => form.setTdsOf(bill.voucherId, value)} />
              ) },
            ]} />
          <BoxGrid boxes={CLUB_BOXES} idPrefix="cl" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} shownOf={(box) => shownClub[box.key]} lockedOf={() => isPosted} />
          <ActionBar note={form.message}>
            <Btn kind="save" onClick={form.clubInvoices} disabled={Boolean(club) || form.isBusy}><Layers /> Club Invoices</Btn>
            <Btn kind="save" onClick={form.clubInvoices} disabled={!club || isPosted || form.isBusy}><Pencil /> Modify</Btn>
            <Btn kind="danger" onClick={form.removeClub} disabled={!club || isPosted}><Trash2 /> Delete</Btn>
            <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
          </ActionBar>
          {club && (
            <div className="tw:text-[10.5px] tw:text-muted-foreground">
              {isPosted ? 'Posted - ' + club.voucherNumber + ' (' + club.voucherStatus + '). A posted invoice cannot be changed' : 'Clubbed, not posted'} | Entered {club.enteredBy ? 'by ' + club.enteredBy + ' ' : ''}on {fmtDate(club.createdAt)}
              {club.modifiedBy ? ' | Modified by ' + club.modifiedBy + ' on ' + fmtDate(club.updatedAt) : ''}
            </div>
          )}
        </div>
      </Box>

      <Box title="2. Post the Remittance" className="tw:bg-card">
        {club ? (
          <div className="tw:flex tw:flex-col tw:gap-2.5">
            <BoxGrid boxes={POSTING_BOXES} idPrefix="cp" look={look} valueOf={(box) => posting[box.key]} onChange={(box, value) => form.setPostingBox(box.key, value)} shownOf={(box) => shownPosting[box.key]} />
            <Box title="GST on the Bank Charges" className="tw:bg-card" pad={8}>
              <GstRows block={posting} onChange={form.setGst} ledgers={look.ledger} base={chargeInr} idPrefix="cg" />
            </Box>
            {totals.tdsReceivableFc > 0 && (
              <Box title="TDS Receivable" className="tw:bg-card" pad={8}>
                <BoxGrid boxes={TDS_RECEIVABLE_BOXES} idPrefix="cr" look={look} valueOf={(box) => posting.tdsReceivable[box.key]} onChange={(box, value) => form.setTdsBlock('tdsReceivable', box.key, value)}
                  shownOf={(box) => shownTds(totals.tdsReceivableFc, totals.postedTdsReceivableInr)[box.key]} />
              </Box>
            )}
            {totals.tdsPayableFc > 0 && (
              <Box title="TDS Payable" className="tw:bg-card" pad={8}>
                <BoxGrid boxes={TDS_PAYABLE_BOXES} idPrefix="cy" look={look} valueOf={(box) => posting.tdsPayable[box.key]} onChange={(box, value) => form.setTdsBlock('tdsPayable', box.key, value)}
                  shownOf={(box) => shownTds(totals.tdsPayableFc, totals.postedTdsPayableInr)[box.key]} />
              </Box>
            )}
            <BoxGrid boxes={POSTING_CLOSING_BOXES} idPrefix="cp" look={look} valueOf={(box) => posting[box.key]} onChange={(box, value) => form.setPostingBox(box.key, value)} />
            <ActionBar>
              <Btn kind="save" onClick={form.post} disabled={isPosted || form.isBusy}><Save /> Post Invoice</Btn>
              <Btn kind="save" onClick={form.post} disabled={!isPosted || form.isBusy}><Pencil /> Modify</Btn>
              <Btn kind="danger" onClick={form.removePosting} disabled={!isPosted}><Trash2 /> Delete</Btn>
              <Btn onClick={form.print} disabled={!isPosted}><Printer /> Print</Btn>
              <Btn onClick={form.showPreview}><Eye /> Preview Voucher</Btn>
              <Btn onClick={() => setIsAuditOpen(true)} disabled={!isPosted}>Audit Trail</Btn>
            </ActionBar>
            {isPosted && <AttachDocs voucherId={club.voucherId} compact />}
          </div>
        ) : <div className="tw:text-entry tw:text-muted-foreground">Club the invoices first, or open a remittance from the query - its posting is entered here.</div>}
      </Box>

      <Box title="3. Banker Reports" className="tw:bg-card">
        <BoxGrid boxes={BANKER_BOXES} idPrefix="cb" look={look} valueOf={(box) => form.banker[box.key]} onChange={(box, value) => form.setBanker((old) => ({ ...old, [box.key]: value }))} />
        <div className="tw:mt-2.5">
          <ActionBar><Btn onClick={form.printBanker}><Printer /> Print</Btn></ActionBar>
        </div>
      </Box>

      {isAuditOpen && isPosted && <AuditTrailWindow voucherId={club.voucherId} onClose={() => setIsAuditOpen(false)} />}
      {form.preview && (
        <Modal open onClose={() => form.setPreview(null)} width={760} title="Preview Voucher" footer={<Button onClick={() => form.setPreview(null)}>Close</Button>}>
          <PostingTable title="What Post Invoice will post" lines={form.preview.lines} />
        </Modal>
      )}
    </div>
  );
}
