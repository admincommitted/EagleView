// Expense List the way iCAFFE has it: the voucher's boxes (Cash / Bank / Journal, the Book, the cheque), one charge
// line with Add / Submit, the grid of the lines, then TDS, Total, Pay To and the narration. The search strip sits on
// top; a voucher clicked there opens in the boxes for Modify / Delete / Print.
import { useEffect, useState } from 'react';
import { Pencil, Plus, Printer, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { ActionBar, Badge, Box, Btn, Grid, Money, SuggestBox, fmtDate, inr, statusTone, todayIso } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { AttachDocs, ExcelButtons } from '../../extras';
import { printReport } from '../../ReportsDeskParts/reportOutput';
import { editColumns } from '../../VoucherDeskParts/sections/editColumns';
import { blankOf, isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import { AuditTrailWindow, BoxGrid, RowsWindow } from '../../VoucherEntryParts/sections/EntryParts';
import { CLOSING_BOXES, HEADER_BOXES, JOURNAL, LINE_BOXES, RECEIPT_ROWS, SEARCH_BOXES, lineAmount } from '../expenseListBoxes';

const SEARCH_LIMIT = 500;
const WEEK_DAYS = 7;
const DAY_MS = 86400000;
const daysAgo = (days) => new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);
const balanceText = (balance) => (balance ? inr(balance.balance) + ' ' + balance.side : '');

/** The search strip: its boxes, Search / Clear / Print and the vouchers found (a click opens one). */
export function ExpenseSearch({ look, onOpen, activeId, refreshKey }) {
  const blank = () => ({ ...blankOf(SEARCH_BOXES), from: daysAgo(WEEK_DAYS), to: todayIso() });
  const [filters, setFilters] = useState(blank);
  const [rows, setRows] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const run = async () => {
    setIsBusy(true); setMessage('');
    try {
      setRows(await accountsApi.expenseListSearch(Object.fromEntries(Object.entries(filters).filter(([, value]) => !isBlank(value)))));
    } catch (error) {
      setRows([]); setMessage(errorMessage(error));
    }
    setIsBusy(false);
  };
  // a voucher saved, changed or deleted below: a list that is on the screen is read again
  useEffect(() => { if (refreshKey && rows) run(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => { setFilters(blank()); setRows(null); setMessage(''); };
  const print = () => printReport({
    title: 'Expenses List', period: fmtDate(filters.from) + ' to ' + fmtDate(filters.to), scope: 'All', totals: {}, totalKeys: [],
    cols: [['voucherNumber', 'Voucher No'], ['date', 'Date'], ['mode', 'Voucher Type'], ['bookName', 'Book'], ['chqNo', 'Chq/DD No'], ['dockets', 'Docket No'], ['total', 'Total'], ['tds', 'TDS'], ['payTo', 'Pay To'], ['status', 'Status'], ['narration', 'Narration']].map(([key, label]) => ({ key, label })),
    rows: (rows || []).map((row) => ({ ...row, date: fmtDate(row.date) })),
  });
  return (
    <Box title="Search Expense List" className="tw:bg-card">
      <BoxGrid boxes={SEARCH_BOXES} idPrefix="xs" look={look} valueOf={(box) => filters[box.key]} onChange={(box, value) => setFilters((old) => ({ ...old, [box.key]: value }))} />
      <div className="tw:mt-2.5">
        <ActionBar note={message}>
          <Btn kind="primary" onClick={run} disabled={isBusy}><Search /> Search</Btn>
          <Btn kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={print} disabled={!rows || !rows.length}><Printer /> Expenses List</Btn>
          {rows && <span className="tw:ml-auto tw:text-entry tw:font-bold">{rows.length >= SEARCH_LIMIT ? 'First 500 vouchers - narrow the search to see the rest' : rows.length + ' vouchers'}</span>}
        </ActionBar>
      </div>
      {rows && (
        <div className="tw:mt-2.5">
          <Grid title="Voucher Details" maxHeight={260} rows={rows} rowKey={(row) => row.id} activeKey={activeId} onRow={(row) => onOpen(row.id)} empty="No voucher for this search"
            cols={[
              { label: 'Voucher No.', render: (row) => <b className="tw:text-head">{row.voucherNumber}</b> },
              { label: 'Date', render: (row) => fmtDate(row.date) },
              { label: 'Voucher Type', render: (row) => row.mode },
              { label: 'Book', wrap: true, render: (row) => row.bookName },
              { label: 'Chq/DD No', render: (row) => row.chqNo },
              { label: 'Docket No', wrap: true, render: (row) => row.dockets },
              { label: 'Total', right: true, render: (row) => <Money v={row.total} /> },
              { label: 'Status', render: (row) => <Badge tone={statusTone(row.status)}>{row.status}</Badge> },
              { label: 'User Name', render: (row) => row.enteredBy },
              { label: 'Narration', wrap: true, render: (row) => <span className="tw:text-muted-foreground">{row.narration || ''}</span> },
            ]} />
        </div>
      )}
    </Box>
  );
}

export function ExpenseListScreen({ form }) {
  const { header, line, loaded, totals, look } = form;
  const shown = { voucherNumber: loaded ? loaded.voucherNumber : '*******', bookBalance: balanceText(form.bookBalance), amount: lineAmount(line) ? inr(lineAmount(line)) : '', account: form.ledgerName(line.ledgerId), total: inr(totals.total) };
  // the Book is a cash book, a bank book or (Journal) the account that is owed the money; the cheque belongs to Bank
  const headerBoxes = HEADER_BOXES.map((box) => (box.key === 'bookLedgerId' && header.mode === JOURNAL ? { ...box, label: 'Account (Cr.)' } : box));
  const lockedHeader = { branch: Boolean(loaded && header.branch), chqKind: !form.isBank, chqNo: !form.isBank, chqDate: !form.isBank };
  const special = (box) => {
    if (box.type !== 'charge') return null;
    return (
      <SuggestBox id="xl-chargeName" text={line.chargeName || ''} onText={(typed) => form.setLineBox('chargeName', typed.slice(0, 100))} items={look.charges} getKey={(charge) => charge.id} getLabel={(charge) => charge.chargeName}
        getSub={(charge) => charge.chargeType || ''} onPick={form.pickCharge} placeholder="Type the charge" />
    );
  };
  return (
    <Box title="Expense List" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <BoxGrid boxes={headerBoxes} idPrefix="xe" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} shownOf={(box) => shown[box.key]} lockedOf={(box) => Boolean(lockedHeader[box.key])} />
        <Box className="tw:bg-card" pad={8}>
          <BoxGrid boxes={LINE_BOXES} idPrefix="xl" look={look} valueOf={(box) => line[box.key]} onChange={(box, value) => form.setLineBox(box.key, value)} shownOf={(box) => shown[box.key]} special={special} />
          <div className="tw:mt-3 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <Btn kind="primary" onClick={form.add}><Plus /> Add</Btn>
            <Btn kind="primary" onClick={form.submit} disabled={form.editAt < 0}><Pencil /> Submit</Btn>
            <Btn small onClick={() => form.setWindowName('receipts')}>Receipts{line.receipts.length ? ' (' + line.receipts.length + ')' : ''}</Btn>
            <ExcelButtons onFile={form.readSheet} onSample={form.downloadSample} />
          </div>
        </Box>
        <Grid title="Charges" maxHeight={260} empty="Enter a charge above, then Add" rows={form.lines}
          cols={[
            ...editColumns({ onEdit: (entry, index) => form.editLine(index), onDelete: (entry, index) => form.removeLine(index) }),
            { label: 'Charge', wrap: true, render: (entry) => <b>{entry.chargeName}</b> }, { label: 'Account', wrap: true, render: (entry) => form.ledgerName(entry.ledgerId) }, { label: 'Unit', render: (entry) => entry.unit },
            { label: 'Qty', right: true, render: (entry) => entry.quantity }, { label: 'Rate', right: true, render: (entry) => entry.rate }, { label: 'Amount', right: true, render: (entry) => <Money v={lineAmount(entry)} /> },
            { label: 'Docket No', render: (entry) => entry.docketNo }, { label: 'Category', render: (entry) => [entry.category, entry.brDiv].filter(Boolean).join(' - ') }, { label: 'Rcpt No', render: (entry) => entry.receiptNo },
            { label: 'Rcpt Dt', render: (entry) => fmtDate(entry.receiptDate) }, { label: 'Receipts', render: (entry) => (entry.receipts || []).length || '' }, { label: 'Cost Center', render: (entry) => form.costCentreName(entry.costCentreId) }, { label: 'Remarks', wrap: true, render: (entry) => entry.remarks },
          ]} />
        <BoxGrid boxes={CLOSING_BOXES} idPrefix="xe" look={look} valueOf={(box) => header[box.key]} onChange={(box, value) => form.setHeaderBox(box.key, value)} shownOf={(box) => shown[box.key]} />
        <ActionBar note={form.message}>
          <Btn kind="save" onClick={form.save} disabled={Boolean(loaded) || form.isSaving}><Save /> Save</Btn>
          <Btn kind="save" onClick={form.save} disabled={!loaded || form.isSaving}><Pencil /> Modify</Btn>
          <Btn kind="danger" onClick={form.remove} disabled={!loaded}><Trash2 /> Delete</Btn>
          <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={form.print} disabled={!loaded}><Printer /> Print</Btn>
          <Btn onClick={form.printDot} disabled={!loaded}><Printer /> Dot Matrix</Btn>
          <Btn onClick={() => form.setWindowName('audit')} disabled={!loaded}>Audit Trail</Btn>
          <span className="tw:text-entry tw:font-bold">Paid: {inr(totals.paid)}</span>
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
      {form.windowName === 'receipts' && (
        <RowsWindow title="Receipts of the charge" field={RECEIPT_ROWS} rows={line.receipts} look={look} total={lineAmount(line)} onChange={(rows) => form.setLine((old) => ({ ...old, receipts: rows }))} onClose={() => form.setWindowName('')} />
      )}
    </Box>
  );
}
