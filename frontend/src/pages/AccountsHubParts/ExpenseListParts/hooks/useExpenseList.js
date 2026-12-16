import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { lookup, todayIso, useBalance } from '../../ui';
import { claimDocs, newDraftKey, readExcel, sampleExcel } from '../../extras';
import { printVoucher } from '../../printVoucher';
import { printDotMatrix } from '../../VoucherEntryParts/entryPrints';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices, branchParts, branchValue, num } from '../../VoucherEntryParts/voucherEntryBoxes';
import { BANK, BANK_GROUPS, CASH, CASH_GROUPS, JOURNAL, blankHeader, blankLine, expenseLineProblem, expenseTotalsOf } from '../expenseListBoxes';

const EXCEL_COLUMNS = [
  { key: 'charge', label: 'Charge', aliases: ['charge name', 'particulars'] }, { key: 'docketNo', label: 'Docket No', aliases: ['job no', 'docket', 'job'] }, { key: 'quantity', label: 'Qty', aliases: ['quantity'] },
  { key: 'rate', label: 'Rate' }, { key: 'remarks', label: 'Remarks', aliases: ['narration'] }, { key: 'receiptNo', label: 'Rcpt No', aliases: ['receipt no'] }, { key: 'receiptDate', label: 'Rcpt Dt', aliases: ['receipt date'], date: true },
];
const EXCEL_EXAMPLE = [['AIRLINE DO FEE', 'DEL/AI/001', 1, 1500, 'DO charges', 'R-101', '10/12/2026'], ['PARKING', 'DEL/AI/001', 1, 200, '', '', '']];
const day = (value) => (value ? String(value).slice(0, 10) : '');
const asText = (value) => (num(value) ? String(value) : '');
const sameName = (left, right) => String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();
// a saved line as the boxes show it: numbers as text
const shownLine = (saved) => ({
  ...blankLine(), ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => [key, typeof value === 'number' ? String(value) : value])),
  receipts: (saved.receipts || []).map((row) => ({ ...row, amount: String(row.amount) })),
});

/** The Expense List voucher: its boxes, the charge line being typed, the lines added, Save / Modify / Delete. */
export function useExpenseList({ onChanged }) {
  const branches = useMyBranches();
  const [look, setLook] = useState({ ledger: [], costcentre: [], cashBooks: [], bankBooks: [], charges: [] });
  const [header, setHeader] = useState(() => ({ ...blankHeader(), date: todayIso() }));
  const [line, setLine] = useState(blankLine);
  const [lines, setLines] = useState([]);
  const [editAt, setEditAt] = useState(-1);
  const [loaded, setLoaded] = useState(null);
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [windowName, setWindowName] = useState('');
  const [draftKey, setDraftKey] = useState(newDraftKey);
  const bookBalance = useBalance(header.bookLedgerId);

  useEffect(() => {
    const loadLists = async () => {
      const safely = async (read) => { try { return await read(); } catch { return []; } };
      const [ledger, costcentre, cashBooks, bankBooks, charges] = await Promise.all([
        lookup('ledgers'), lookup('costcentres'), lookup('ledgers-in?groups=' + encodeURIComponent(CASH_GROUPS)), lookup('ledgers-in?groups=' + encodeURIComponent(BANK_GROUPS)), safely(() => accountsApi.gstCharges()),
      ]);
      setLook({ ledger, costcentre, cashBooks, bankBooks, charges });
    };
    loadLists();
  }, []);

  // the books the Book box offers: cash books, bank books, or (Journal) the account that is owed the money
  const books = header.mode === CASH ? look.cashBooks : header.mode === BANK ? look.bankBooks : look.ledger;
  const setHeaderBox = (key, value) => setHeader((old) => {
    const next = { ...old, [key]: value };
    // another kind of book: the one picked no longer fits; cheque details belong to a bank payment only
    if (key === 'mode') Object.assign(next, { bookLedgerId: '', ...(value === BANK ? {} : { chqKind: '', chqNo: '', chqDate: '' }) });
    return next;
  });
  const setLineBox = (key, value) => setLine((old) => ({ ...old, [key]: value, ...(key === 'chargeName' ? { ledgerId: '' } : {}) }));
  const pickCharge = (charge) => setLine((old) => ({ ...old, chargeName: charge.chargeName, ledgerId: charge.expenseLedgerId || '' }));

  // ---- the lines
  const startLine = () => { setLine(blankLine()); setEditAt(-1); };
  const put = (isChange) => {
    setMessage('');
    if (isChange && editAt < 0) { setMessage('Click Edit on a line of the grid first'); return; }
    const problem = expenseLineProblem(line);
    if (problem) { setMessage(problem); return; }
    setLines((list) => (isChange ? list.map((item, index) => (index === editAt ? line : item)) : [...list, line]));
    // the next charge is usually for the same docket
    setLine({ ...blankLine(), docketNo: line.docketNo, category: line.category, brDiv: line.brDiv });
    setEditAt(-1);
  };
  const editLine = (index) => { setLine({ ...blankLine(), ...lines[index] }); setEditAt(index); setMessage(''); };
  const removeLine = (index) => {
    setLines((list) => list.filter((item, position) => position !== index));
    if (editAt === index) startLine();
    else if (editAt > index) setEditAt(editAt - 1);
  };

  // ---- the voucher
  const clear = () => { setHeader({ ...blankHeader(), date: todayIso() }); setLines([]); setLoaded(null); startLine(); setMessage(''); setDraftKey(newDraftKey()); };
  const open = async (id, note = '') => {
    try {
      const answer = await accountsApi.expenseListOpen(id);
      const saved = answer.header || {};
      setLoaded({ ...answer.voucher, enteredBy: answer.enteredBy, modifiedBy: answer.modifiedBy });
      setHeader({
        ...blankHeader(), ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== null && value !== undefined)),
        branch: branchValue(saved.branchCode, saved.division), date: day(saved.date || answer.voucher.date), tdsAmount: asText(saved.tdsAmount),
      });
      setLines((answer.lines || []).map(shownLine));
      startLine(); setMessage(note);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const save = async () => {
    setMessage('');
    if (!lines.length && line.chargeName) { setMessage('Click Add to put the line in the grid'); return; }
    const body = { header: { ...header, ...branchParts(header.branch) }, lines };
    setIsSaving(true);
    try {
      if (loaded) {
        await accountsApi.expenseListModify(loaded.id, body);
        await open(loaded.id, 'Updated');
      } else {
        const { id } = await accountsApi.expenseListSave(body);
        await claimDocs(draftKey, id);
        await open(id, 'Saved');
      }
      onChanged();
    } catch (error) {
      setMessage('Not saved: ' + errorMessage(error));
    }
    setIsSaving(false);
  };
  const remove = async () => {
    if (!loaded || !(await askConfirm({ title: 'Delete voucher', message: 'Delete voucher ' + loaded.voucherNumber + '? It is removed from the books; the audit trail keeps a copy.', okLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await accountsApi.voucherDeskDelete(loaded.id);
      clear(); setMessage('Deleted'); onChanged();
    } catch (error) {
      setMessage('Not deleted: ' + errorMessage(error));
    }
  };
  const print = async () => {
    try {
      if (!printVoucher(await accountsApi.voucherDeskVoucher(loaded.id))) setMessage('Allow pop-ups for this site to print');
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };

  const printDot = async () => {
    try {
      if (!printDotMatrix(await accountsApi.voucherDeskVoucher(loaded.id))) setMessage('Allow pop-ups for this site to print');
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };

  // ---- Read Excel: one row a charge
  const readSheet = async (file) => {
    setMessage('');
    try {
      const skipped = [];
      const read = [];
      for (const row of await readExcel(file, EXCEL_COLUMNS)) {
        const at = 'row ' + row._row;
        const charge = look.charges.find((entry) => sameName(entry.chargeName, row.charge));
        if (!charge) { skipped.push(at + ' (charge "' + row.charge + '" is not in GST Charges)'); continue; }
        if (!charge.expenseLedgerId) { skipped.push(at + ' (charge "' + row.charge + '" has no Expense Head)'); continue; }
        if (!(num(row.quantity) > 0) || !(num(row.rate) > 0)) { skipped.push(at + ' (no Qty or Rate)'); continue; }
        if (!String(row.docketNo || '').trim()) { skipped.push(at + ' (no Docket No)'); continue; }
        read.push({
          ...blankLine(), chargeName: charge.chargeName, ledgerId: charge.expenseLedgerId, quantity: String(num(row.quantity)), rate: String(num(row.rate)), docketNo: String(row.docketNo).trim().slice(0, 50),
          remarks: String(row.remarks || '').slice(0, 100), receiptNo: String(row.receiptNo || '').slice(0, 20), receiptDate: day(row.receiptDate),
        });
      }
      if (read.length) setLines((list) => [...list, ...read]);
      setMessage((read.length ? 'Read ' + read.length + ' lines from Excel' : 'Nothing read') + (skipped.length ? ' - skipped ' + skipped.slice(0, 5).join(', ') : ''));
    } catch (error) {
      setMessage('Could not read the Excel: ' + error.message);
    }
  };
  const downloadSample = () => sampleExcel('expense_list_sample', EXCEL_COLUMNS, EXCEL_EXAMPLE);

  const nameOf = (list, id) => (list.find((item) => String(item.id) === String(id)) || {}).name || '';
  return {
    look: { ...look, books, branches: branchChoices(branches.list) }, isJournal: header.mode === JOURNAL, isBank: header.mode === BANK, header, setHeaderBox, bookBalance,
    line, setLine, setLineBox, pickCharge, lines, editAt, add: () => put(false), submit: () => put(true), editLine, removeLine, totals: expenseTotalsOf(header, lines),
    ledgerName: (id) => nameOf(look.ledger, id), costCentreName: (id) => nameOf(look.costcentre, id),
    loaded, draftKey, message, isSaving, windowName, setWindowName, open, save, remove, clear, print, printDot, readSheet, downloadSample,
  };
}
