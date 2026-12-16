import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { accountsApi } from '../../accountsApi';
import { lookup, todayIso } from '../../ui';
import { claimDocs, ledgerByName, newDraftKey, readExcel, sampleExcel } from '../../extras';
import { printVoucher } from '../../printVoucher';
import { printDotMatrix } from '../entryPrints';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { isOn } from '../../MastersDeskParts/sections/MasterCrud';
import {
  AGAINST_REF, GST_HEADS, INR, blankJournalHeader, blankJournalLine, branchChoices, branchParts, branchValue, journalLineProblem, journalTotalsOf, needsReference, num,
} from '../voucherEntryBoxes';

const EXCEL_COLUMNS = [
  { key: 'account', label: 'Account Name', aliases: ['account', 'ledger', 'party'] }, { key: 'debit', label: 'Debit', aliases: ['dr amount'] }, { key: 'credit', label: 'Credit', aliases: ['cr amount'] },
  { key: 'referenceNo', label: 'Reference No', aliases: ['ref no', 'reference', 'bill no'] }, { key: 'billDate', label: 'Bill Date', aliases: ['ref date'], date: true },
  { key: 'billAmount', label: 'Bill Amt', aliases: ['ref amount', 'ref amt'] }, { key: 'docketNo', label: 'Docket No', aliases: ['job no', 'job', 'docket'] }, { key: 'narration', label: 'Narration', aliases: ['remarks'] },
];
const EXCEL_EXAMPLE = [['AIR FREIGHT EXPENSE', 10000, '', 'XYZ-55', '30/10/2026', 11800, 'DEL/AE/001', 'Freight Oct'], ['XYZ AIRLINES', '', 10000, 'XYZ-55', '', '', 'DEL/AE/001', '']];
const day = (value) => (value ? String(value).slice(0, 10) : '');
const yesNo = (value) => (isOn(value) ? '1' : '0');
const GST_KEYS = GST_HEADS.flatMap(([key]) => [key + 'LedgerId', key + 'Rate', key + 'Amount']);
const BLANK_WHEN_ZERO = ['billAmount', 'tdsRate', 'tdsOn', ...GST_KEYS.filter((key) => !key.endsWith('LedgerId'))];

const shownLine = (entry) => ({
  ...blankJournalLine(), ...Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== null && value !== undefined)),
  ...Object.fromEntries(BLANK_WHEN_ZERO.filter((key) => !num(entry[key])).map((key) => [key, ''])),
  isTds: yesNo(entry.isTds), isGst: yesNo(entry.isGst),
});
// the open bills of an account, receivable and payable alike: a journal may adjust either
const openBillsOf = async (ledgerId) => {
  const answers = await Promise.all(['receivable', 'payable'].map(async (type) => {
    try { return (await accountsApi.pendingBills({ ledgerId, type })).bills || []; } catch { return []; }
  }));
  return answers.flat().map((bill) => ({ voucherId: bill.voucherId || '', billNo: bill.billNo || bill.refNo || '', date: day(bill.date), amount: bill.amount, pending: bill.pending }));
};

/** The Journal Voucher: the voucher's boxes, the line being typed, the lines added, Save. */
export function useJournalEntry({ onChanged }) {
  const branches = useMyBranches();
  const companyBranches = useWorkspaceStore((state) => state.branches);
  const [look, setLook] = useState({ ledger: [], costcentre: [] });
  const [header, setHeader] = useState(() => ({ ...blankJournalHeader(), date: todayIso() }));
  const [line, setLine] = useState(blankJournalLine);
  const [entries, setEntries] = useState([]);
  const [editAt, setEditAt] = useState(-1);
  const [loaded, setLoaded] = useState(null);
  const [party, setParty] = useState(null);
  const [bills, setBills] = useState([]);
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [windowName, setWindowName] = useState('');
  const [draftKey, setDraftKey] = useState(newDraftKey);

  useEffect(() => {
    const loadLists = async () => {
      const [ledger, costcentre] = await Promise.all([lookup('ledgers'), lookup('costcentres')]);
      setLook({ ledger, costcentre });
    };
    loadLists();
  }, []);

  // the PARTY's own details: its addresses for the Address box, its GSTIN for a GST line
  useEffect(() => {
    setParty(null); setBills([]);
    if (!line.ledgerId) return undefined;
    let isCurrent = true;
    const loadParty = async () => {
      try {
        const ledger = await accountsApi.mastersLedger(line.ledgerId);
        if (isCurrent) setParty(ledger);
      } catch {
        // the boxes stay open for typing
      }
    };
    loadParty();
    return () => { isCurrent = false; };
  }, [line.ledgerId]);
  // Against Ref.: the Reference No is picked from the account's open bills
  const wantsBills = line.referenceType === AGAINST_REF && Boolean(line.ledgerId);
  useEffect(() => {
    if (!wantsBills) return undefined;
    let isCurrent = true;
    const loadBills = async () => { const found = await openBillsOf(line.ledgerId); if (isCurrent) setBills(found); };
    loadBills();
    return () => { isCurrent = false; };
  }, [wantsBills, line.ledgerId]);

  const setHeaderBox = (key, value) => setHeader((old) => ({ ...old, [key]: value, ...(key === 'currency' && value === INR ? { exRate: '1' } : {}) }));
  const setLineBox = (key, value) => setLine((old) => {
    const next = { ...old, [key]: value };
    if (key === 'ledgerId') Object.assign(next, { address: '', referenceNo: '', againstVoucherId: '' });
    if (key === 'referenceType') Object.assign(next, { againstVoucherId: '', ...(needsReference(next) ? {} : { referenceNo: '', billDate: '', billAmount: '' }) });
    if (key === 'referenceNo') next.againstVoucherId = '';
    // a TDS line: TDS On x rate is the amount
    if (isOn(next.isTds) && ['tdsOn', 'tdsRate'].includes(key) && num(next.tdsOn) && num(next.tdsRate)) next.amount = String(Math.round(num(next.tdsOn) * num(next.tdsRate) / 100));
    if (key === 'isGst' && isOn(value) && !next.gstin && party && party.gstin) next.gstin = party.gstin;
    if (key === 'isGst' && !isOn(value)) Object.assign(next, { gstin: '', sac: '', ...Object.fromEntries(GST_KEYS.map((gstKey) => [gstKey, ''])) });
    if (key === 'isTds' && !isOn(value)) Object.assign(next, { tdsPartyName: '', tdsPartyAddress: '', tdsRate: '', tdsOn: '' });
    return next;
  });
  const pickBill = (bill) => setLine((old) => ({ ...old, referenceNo: bill.billNo, againstVoucherId: bill.voucherId, billDate: bill.date, billAmount: String(bill.amount ?? '') }));

  // ---- the lines
  const startLine = () => { setLine(blankJournalLine()); setEditAt(-1); };
  const put = (isChange) => {
    setMessage('');
    if (isChange && editAt < 0) { setMessage('Click Edit on a line of the grid first'); return; }
    const problem = journalLineProblem(line);
    if (problem) { setMessage(problem); return; }
    setEntries((list) => (isChange ? list.map((item, index) => (index === editAt ? line : item)) : [...list, line]));
    startLine();
  };
  const editEntry = (index) => { setLine({ ...blankJournalLine(), ...entries[index] }); setEditAt(index); setMessage(''); };
  const removeEntry = (index) => {
    setEntries((list) => list.filter((item, position) => position !== index));
    if (editAt === index) startLine();
    else if (editAt > index) setEditAt(editAt - 1);
  };

  // ---- the voucher
  const clear = () => { setHeader({ ...blankJournalHeader(), date: todayIso() }); setEntries([]); setLoaded(null); startLine(); setMessage(''); setDraftKey(newDraftKey()); };
  const open = async (id, note = '') => {
    try {
      const answer = await accountsApi.voucherEntryOpen('journal', id);
      const saved = answer.header || {};
      setLoaded({ ...answer.voucher, hasBranch: Boolean(saved.branchCode && saved.division), isFromEarlierScreen: Boolean(answer.isFromEarlierScreen), modifiedBy: answer.modifiedBy });
      setHeader({ ...blankJournalHeader(), ...saved, branch: branchValue(saved.branchCode, saved.division), date: day(saved.date || answer.voucher.date), exRate: String(saved.exRate || 1) });
      setEntries((answer.entries || []).map(shownLine));
      startLine(); setMessage(note);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const save = async () => {
    setMessage('');
    if (!entries.length && line.ledgerId) { setMessage('Click Add to put the line in the grid'); return; }
    const body = { header: { ...header, ...branchParts(header.branch) }, entries };
    setIsSaving(true);
    try {
      if (loaded) {
        await accountsApi.voucherEntryModify('journal', loaded.id, body);
        await open(loaded.id, 'Updated');
      } else {
        const { id } = await accountsApi.voucherEntrySave('journal', body);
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
      // the Print box of the voucher picks the printer: Dot Matrix prints plain text, 80 columns
      const voucher = await accountsApi.voucherDeskVoucher(loaded.id);
      const isPrinted = header.printOption === 'Dot Matrix' ? printDotMatrix(voucher) : printVoucher(voucher);
      if (!isPrinted) setMessage('Allow pop-ups for this site to print');
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };

  const readSheet = async (file) => {
    setMessage('');
    try {
      const skipped = [];
      const read = [];
      for (const row of await readExcel(file, EXCEL_COLUMNS)) {
        const ledger = ledgerByName(look.ledger, row.account);
        const dc = num(row.debit) ? 'Dr' : num(row.credit) ? 'Cr' : '';
        if (!ledger) { skipped.push('row ' + row._row + ' ("' + row.account + '" not found)'); continue; }
        if (!dc) { skipped.push('row ' + row._row + ' (no Debit or Credit amount)'); continue; }
        read.push({
          ...blankJournalLine(), ledgerId: ledger.id, dc, amount: String(num(row.debit) || num(row.credit)), referenceType: row.referenceNo ? 'New Ref.' : 'None', referenceNo: row.referenceNo,
          billDate: row.billDate, billAmount: row.billAmount ? String(num(row.billAmount)) : '', docketNo: row.docketNo, narration: String(row.narration || '').slice(0, 140),
        });
      }
      if (read.length) setEntries((list) => [...list, ...read]);
      setMessage((read.length ? 'Read ' + read.length + ' lines from Excel' : 'Nothing read') + (skipped.length ? ' - skipped ' + skipped.slice(0, 5).join(', ') : ''));
    } catch (error) {
      setMessage('Could not read the Excel: ' + error.message);
    }
  };
  const downloadSample = () => sampleExcel('journal_voucher_sample', EXCEL_COLUMNS, EXCEL_EXAMPLE);

  const nameOf = (list, id) => (list.find((item) => String(item.id) === String(id)) || {}).name || '';
  const ownBranch = (companyBranches || []).find((branch) => String(branch.branchCode || branch.branch_code || '').toUpperCase() === branchParts(header.branch).branchCode);
  return {
    look: { ...look, branches: branchChoices(branches.list) }, ownStateCode: String((ownBranch && ownBranch.gstin) || '').slice(0, 2), header, setHeaderBox, line, setLineBox, setLine, pickBill,
    party, bills, addresses: ((party && party.addresses) || []).map((address) => [address.address, address.address2, address.city].filter(Boolean).join(', ')).filter(Boolean),
    entries, editAt, add: () => put(false), submit: () => put(true), editEntry, removeEntry, totals: journalTotalsOf(header, entries),
    ledgerName: (id) => nameOf(look.ledger, id), costCentreName: (id) => nameOf(look.costcentre, id),
    loaded, draftKey, message, isSaving, windowName, setWindowName, open, save, remove, clear, print, readSheet, downloadSample,
  };
}
