import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { lookup, todayIso } from '../../ui';
import { claimDocs, newDraftKey, readExcel, sampleExcel } from '../../extras';
import { printVoucher } from '../../printVoucher';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices, branchParts, branchValue, num } from '../../VoucherEntryParts/voucherEntryBoxes';
import { BANK_GROUPS, blankHeader, blankLine, lineGainLossOf, remittanceLineProblem, remittanceTotalsOf } from '../remittanceBoxes';

const EXCEL_COLUMNS = [
  { key: 'billNo', label: 'Bill No', aliases: ['invoice no', 'bill'] }, { key: 'tdsFc', label: 'TDS (FC)', aliases: ['tds'] }, { key: 'paidFc', label: 'Paid (FC)', aliases: ['paid', 'amount'] },
  { key: 'docketNo', label: 'Docket No', aliases: ['job no', 'docket', 'job'] },
];
const EXCEL_EXAMPLE = [['DL/26/AE/0001', 20, 980, 'DEL/AE/001'], ['DL/26/AE/0002', '', 500, 'DEL/AE/002']];
const day = (value) => (value ? String(value).slice(0, 10) : '');
const asText = (value) => (num(value) ? String(value) : '');
const sameName = (left, right) => String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();
const lineOfBill = (bill) => ({ ...blankLine(), ...Object.fromEntries(Object.entries(bill).map(([key, value]) => [key, typeof value === 'number' ? String(value) : value])) });

/** Remittance (On Account): its boxes, the invoice line being typed, the lines added, Save / Modify / Delete. */
export function useRemittanceOnAccount({ onChanged }) {
  const branches = useMyBranches();
  const [look, setLook] = useState({ ledger: [], books: [] });
  const [header, setHeader] = useState(() => ({ ...blankHeader(), date: todayIso() }));
  const [line, setLine] = useState(blankLine);
  const [lines, setLines] = useState([]);
  const [editAt, setEditAt] = useState(-1);
  const [loaded, setLoaded] = useState(null);
  // the party's open foreign-currency invoices, and what it owes in the currency of the remittance
  const [owed, setOwed] = useState({ bills: [], partyFc: 0, partyInr: 0 });
  const [openRound, setOpenRound] = useState(0);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [windowName, setWindowName] = useState('');
  const [draftKey, setDraftKey] = useState(newDraftKey);

  useEffect(() => {
    const loadLists = async () => {
      const [ledger, books] = await Promise.all([lookup('ledgers'), lookup('ledgers-in?groups=' + encodeURIComponent(BANK_GROUPS))]);
      setLook({ ledger, books });
    };
    loadLists();
  }, []);

  const loadedId = loaded ? loaded.id : '';
  useEffect(() => {
    setOwed({ bills: [], partyFc: 0, partyInr: 0 });
    if (!header.partyLedgerId) return undefined;
    let isCurrent = true;
    const loadBills = async () => {
      try {
        const answer = await accountsApi.remittanceOnAccountBills({ ledgerId: header.partyLedgerId, direction: header.direction, currency: header.currency, exceptId: loadedId });
        if (isCurrent) setOwed(answer);
      } catch {
        // the Bill No box stays empty
      }
    };
    loadBills();
    return () => { isCurrent = false; };
  }, [header.partyLedgerId, header.direction, header.currency, loadedId, openRound]);

  const setHeaderBox = (key, value) => {
    // another party or direction: the invoices listed belong to the one before
    if (['partyLedgerId', 'direction'].includes(key)) { setLines([]); setLine(blankLine()); setEditAt(-1); }
    setHeader((old) => ({ ...old, [key]: value }));
  };
  const setLineBox = (key, value) => setLine((old) => ({ ...old, [key]: value }));
  // Bill No: the bill's own date, currency, rate and what is still open come with it; Paid (FC) starts at what is open
  const pickBill = (voucherId) => {
    const bill = owed.bills.find((entry) => String(entry.voucherId) === String(voucherId));
    setLine(bill ? { ...lineOfBill(bill), paidFc: String(bill.openFc), tdsFc: '' } : blankLine());
  };

  // ---- the lines
  const startLine = () => { setLine(blankLine()); setEditAt(-1); };
  const put = (isChange) => {
    setMessage('');
    if (isChange && editAt < 0) { setMessage('Click Edit on a line of the grid first'); return; }
    const problem = remittanceLineProblem(header, line, lines, isChange ? editAt : -1);
    if (problem) { setMessage(problem); return; }
    setLines((list) => (isChange ? list.map((item, index) => (index === editAt ? line : item)) : [...list, line]));
    startLine();
  };
  const editLine = (index) => { setLine({ ...blankLine(), ...lines[index] }); setEditAt(index); setMessage(''); };
  const removeLine = (index) => {
    setLines((list) => list.filter((item, position) => position !== index));
    if (editAt === index) startLine();
    else if (editAt > index) setEditAt(editAt - 1);
  };

  // ---- the remittance
  const bodyOf = () => ({ header: { ...header, ...branchParts(header.branch) }, lines, voucherId: loadedId });
  const clear = () => { setHeader({ ...blankHeader(), date: todayIso() }); setLines([]); setLoaded(null); startLine(); setMessage(''); setDraftKey(newDraftKey()); };
  const open = async (id, note = '') => {
    try {
      const answer = await accountsApi.remittanceOnAccountOpen(id);
      const saved = answer.header || {};
      setLoaded({ ...answer.voucher, enteredBy: answer.enteredBy, modifiedBy: answer.modifiedBy });
      setHeader({
        ...blankHeader(), ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => [key, typeof value === 'number' ? String(value) : value])),
        branch: branchValue(saved.branchCode, saved.division), date: day(saved.date || answer.voucher.date), bankChargeFc: asText(saved.bankChargeFc), tdsRate: asText(saved.tdsRate), tdsOnFc: asText(saved.tdsOnFc),
        partyLedgerId: saved.partyLedgerId || '', bankLedgerId: saved.bankLedgerId || '', gainLossLedgerId: saved.gainLossLedgerId || '', bankChargeLedgerId: saved.bankChargeLedgerId || '', tdsLedgerId: saved.tdsLedgerId || '',
      });
      setLines((answer.lines || []).map((saved_) => ({ ...lineOfBill(saved_), tdsFc: asText(saved_.tdsFc) })));
      startLine(); setMessage(note); setOpenRound((round) => round + 1);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const save = async () => {
    setMessage('');
    if (!lines.length && line.voucherId) { setMessage('Click + Add to put the invoice in the grid'); return; }
    setIsSaving(true);
    try {
      if (loaded) {
        await accountsApi.remittanceOnAccountModify(loaded.id, bodyOf());
        await open(loaded.id, 'Updated');
      } else {
        const { id } = await accountsApi.remittanceOnAccountSave(bodyOf());
        await claimDocs(draftKey, id);
        await open(id, 'Saved');
      }
      onChanged();
    } catch (error) {
      setMessage('Not saved: ' + errorMessage(error));
    }
    setIsSaving(false);
  };
  // Preview Voucher: the Dr / Cr lines Save would post
  const showPreview = async () => {
    setMessage('');
    try {
      setPreview(await accountsApi.remittanceOnAccountPreview(bodyOf()));
    } catch (error) {
      setMessage('Preview: ' + errorMessage(error));
    }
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

  // ---- Read Excel: one row an invoice of the party, by its Bill No
  const readSheet = async (file) => {
    setMessage('');
    try {
      const skipped = [];
      const read = [];
      for (const row of await readExcel(file, EXCEL_COLUMNS)) {
        const at = 'row ' + row._row;
        const bill = owed.bills.find((entry) => sameName(entry.billNo, row.billNo));
        if (!bill) { skipped.push(at + ' (bill "' + row.billNo + '" is not an open bill of this party)'); continue; }
        const filled = { ...lineOfBill(bill), tdsFc: asText(row.tdsFc), paidFc: asText(row.paidFc), docketNo: String(row.docketNo || bill.docketNo || '').trim().slice(0, 50) };
        const problem = remittanceLineProblem(header, filled, [...lines, ...read], -1);
        if (problem) { skipped.push(at + ' (' + problem + ')'); continue; }
        read.push(filled);
      }
      if (read.length) setLines((list) => [...list, ...read]);
      setMessage((read.length ? 'Read ' + read.length + ' invoices from Excel' : 'Nothing read') + (skipped.length ? ' - skipped ' + skipped.slice(0, 5).join(', ') : ''));
    } catch (error) {
      setMessage('Could not read the Excel: ' + error.message);
    }
  };
  const downloadSample = () => sampleExcel('remittance_on_account_sample', EXCEL_COLUMNS, EXCEL_EXAMPLE);

  const nameOf = (id) => (look.ledger.find((item) => String(item.id) === String(id)) || {}).name || '';
  return {
    look: { ...look, branches: branchChoices(branches.list) }, header, setHeaderBox, owed, line, setLineBox, pickBill, lines, editAt, add: () => put(false), submit: () => put(true), editLine, removeLine,
    totals: remittanceTotalsOf(header, lines), lineGainLoss: (entry) => lineGainLossOf(header, entry), nameOf, preview, setPreview, showPreview,
    loaded, draftKey, message, isSaving, windowName, setWindowName, open, save, remove, clear, print, readSheet, downloadSample,
  };
}
