import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { accountsApi } from '../../accountsApi';
import { fyStart, lookup, todayIso, useBalance } from '../../ui';
import { claimDocs, ledgerByName, newDraftKey, readExcel, sampleExcel } from '../../extras';
import { printVoucher } from '../../printVoucher';
import { printAdvices, printCheque, printDotMatrix } from '../entryPrints';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { isOn } from '../../MastersDeskParts/sections/MasterCrud';
import {
  AGAINST_REF, BOOK_GROUPS, CASH_SCREENS, INR, amountOf, blankCashHeader, blankCashLine, branchChoices, branchParts, branchValue, cashLineProblem, cashTotalsOf, num, round2,
  tdsOf,
} from '../voucherEntryBoxes';

const EXCEL_COLUMNS = [
  { key: 'account', label: 'Account Name', aliases: ['account', 'party', 'ledger'] }, { key: 'amount', label: 'Amount' },
  { key: 'docketNo', label: 'Docket No', aliases: ['job no', 'job', 'docket'] }, { key: 'tdsAccount', label: 'TDS Account' }, { key: 'tdsAmount', label: 'TDS Amount', aliases: ['tds'] },
];
const EXCEL_EXAMPLE = [['ABC EXPORTS', 11800, 'DEL/AE/001', '', '']];
// boxes of a line that show nothing rather than a zero when the voucher is opened again
const BLANK_WHEN_ZERO = ['tdsOnAmount', 'tdsRate', 'tdsAmount', 'bankCharge', 'fcAmount'];
const DOCKET_TYPES = ['On Account', 'Advance'];

const day = (value) => (value ? String(value).slice(0, 10) : '');
const billKey = (bill) => (bill.voucherId ? 'v' + bill.voucherId : 'r' + String(bill.billNo || '').toUpperCase());
const usedBills = (bills) => (bills || []).filter((bill) => num(bill.paidAmount) > 0 || num(bill.tds) > 0);
// AE / AI / SE / SI of a docket no (DEL/AE/101)
const divisionOf = (docketNo) => (/(?:^|\/|-)(AE|AI|SE|SI)(?:\/|-|$)/.exec(String(docketNo || '').toUpperCase()) || [])[1] || '';

// the GSTINs of an account: those of its Party Address rows (the default one first), else its own
const gstinChoicesOf = (ledger) => {
  const fromAddresses = (ledger.addresses || []).filter((address) => address.gstin).map((address) => ({ gstin: address.gstin, state: address.state || '' }));
  const choices = fromAddresses.length || !ledger.gstin ? fromAddresses : [{ gstin: ledger.gstin, state: ledger.state || '' }];
  return choices.filter((choice, index) => choices.findIndex((other) => other.gstin === choice.gstin) === index);
};

const shownEntry = (entry) => ({
  ...blankCashLine(), ...entry,
  ...Object.fromEntries(BLANK_WHEN_ZERO.filter((key) => !num(entry[key])).map((key) => [key, ''])),
  exRate: entry.currency && entry.currency !== INR ? entry.exRate : '',
  advanceGst: entry.advanceGst || {}, challan: entry.challan || {}, bankBill: entry.bankBill || {}, fixedDeposit: entry.fixedDeposit || {},
});

/** The Receipt Voucher / Payment Voucher: the voucher's boxes, the account line being typed, the lines added, Save. */
export function useCashEntry({ screen, onChanged }) {
  const config = CASH_SCREENS[screen];
  const isPayment = screen === 'payment';
  const branches = useMyBranches();
  const companyBranches = useWorkspaceStore((state) => state.branches);
  const [look, setLook] = useState({ ledger: [], books: [], costcentre: [] });
  const [header, setHeader] = useState(() => ({ ...blankCashHeader(), date: todayIso() }));
  const [line, setLine] = useState(blankCashLine);
  const [entries, setEntries] = useState([]);
  const [editAt, setEditAt] = useState(-1);
  const [loaded, setLoaded] = useState(null);
  const [party, setParty] = useState(null);
  const [billRange, setBillRange] = useState(() => ({ from: fyStart(), to: todayIso() }));
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [windowName, setWindowName] = useState('');
  const [draftKey, setDraftKey] = useState(newDraftKey);
  const bookBalance = useBalance(header.bookLedgerId);
  // an account the user has just picked (not one of a line opened for a change) may open the Fixed Deposit window
  const isJustPicked = useRef(false);

  useEffect(() => {
    const loadLists = async () => {
      const [ledger, books, costcentre] = await Promise.all([lookup('ledgers'), lookup('ledgers-in?groups=' + encodeURIComponent(BOOK_GROUPS)), lookup('costcentres')]);
      setLook({ ledger, books, costcentre });
    };
    loadLists();
  }, []);

  // the account's own details: its GSTINs and state, its TDS account, whether it is a Fixed Deposit
  useEffect(() => {
    setParty(null);
    if (!line.ledgerId) return undefined;
    let isCurrent = true;
    const loadParty = async () => {
      try {
        const ledger = await accountsApi.mastersLedger(line.ledgerId);
        if (!isCurrent) return;
        setParty(ledger);
        const [first] = gstinChoicesOf(ledger);
        setLine((old) => (String(old.ledgerId) !== String(ledger.id) ? old : {
          ...old, gstin: old.gstin || (first ? first.gstin : ''), state: old.state || (first ? first.state : ledger.state || ''), tdsLedgerId: old.tdsLedgerId || ledger.partyTdsLedgerId || '',
        }));
        if (isJustPicked.current && isPayment && isOn(ledger.isFixedDeposit)) setWindowName('fixedDeposit');
      } catch {
        // the boxes stay open for typing
      }
      isJustPicked.current = false;
    };
    loadParty();
    return () => { isCurrent = false; };
  }, [line.ledgerId]); // eslint-disable-line react-hooks/exhaustive-deps

  // what a box changes in the boxes beside it
  const withReaction = (old, key, value) => {
    const next = { ...old, [key]: value };
    if (key === 'ledgerId') return { ...next, gstin: '', state: '', bills: [], tdsLedgerId: '', tdsSection: '', tdsRate: '', fixedDeposit: {} };
    if (key === 'currency' && value === INR) return { ...next, exRate: '', fcAmount: '' };
    if (['currency', 'exRate', 'fcAmount'].includes(key) && next.currency !== INR) next.amount = num(next.fcAmount) && num(next.exRate) ? String(round2(num(next.fcAmount) * num(next.exRate))) : '';
    if (key === 'referenceType') {
      if (value !== AGAINST_REF) next.bills = [];
      if (!DOCKET_TYPES.includes(value)) next.docketNo = '';
    }
    if (key === 'isMultiTds' && !isOn(value)) next.tdsRows = [];
    // Payment: TDS On Amt. x rate is the TDS, and the cheque is what is left
    if (isPayment && num(next.tdsOnAmount)) {
      if (['tdsOnAmount', 'tdsRate'].includes(key)) next.tdsAmount = String(Math.round(num(next.tdsOnAmount) * num(next.tdsRate) / 100));
      if (['tdsOnAmount', 'tdsRate', 'tdsAmount'].includes(key)) next.amount = String(round2(num(next.tdsOnAmount) - num(next.tdsAmount)));
    }
    return next;
  };
  const setLineBox = (key, value) => {
    if (key === 'ledgerId') isJustPicked.current = true;
    setLine((old) => withReaction(old, key, value));
    if (key === 'isMultiTds' && isOn(value)) setWindowName('tdsRows');
  };
  const setHeaderBox = (key, value) => setHeader((old) => ({ ...old, [key]: value }));
  const pickGstin = (gstin) => setLine((old) => ({ ...old, gstin, state: (gstinChoicesOf(party || {}).find((choice) => choice.gstin === gstin) || {}).state || old.state }));

  // Payment: the rate of the account's TDS section comes from the server once there is an amount to take it on
  const hasTdsBase = isPayment && num(line.tdsOnAmount) > 0;
  useEffect(() => {
    if (!hasTdsBase || !line.ledgerId || line.tdsRate !== '') return undefined;
    let isCurrent = true;
    const askRate = async () => {
      try {
        const answer = await accountsApi.voucherEntryTdsRate({ ledgerId: line.ledgerId, date: header.date, amount: num(line.tdsOnAmount) });
        if (!isCurrent) return;
        setLine((old) => withReaction({ ...old, tdsSection: answer.section || '', tdsLedgerId: old.tdsLedgerId || answer.tdsLedgerId || '' }, 'tdsRate', String(answer.rate || 0)));
        setNotice(answer.note ? 'TDS ' + (answer.section || '') + ': ' + answer.note : '');
      } catch {
        // the rate is typed by hand
      }
    };
    askRate();
    return () => { isCurrent = false; };
  }, [hasTdsBase, line.ledgerId, header.date]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- bill-wise (Against Ref.)
  const fetchBills = async () => {
    setMessage('');
    if (!line.ledgerId) { setMessage('Select Account'); return; }
    try {
      const answer = await accountsApi.pendingBills({ ledgerId: line.ledgerId, type: config.pending });
      const typed = new Map(usedBills(line.bills).map((bill) => [billKey(bill), bill]));
      const due = (answer.bills || []).filter((bill) => day(bill.date) >= billRange.from && day(bill.date) <= billRange.to).map((bill) => ({
        voucherId: bill.voucherId || '', billNo: bill.billNo || bill.refNo || '', branch: '', division: divisionOf(bill.jobNo), date: day(bill.date), billAmount: bill.amount, dueAmount: bill.pending,
        paidAmount: '', tds: '', isShort: 0, matchNo: '', isExcess: 0,
      }));
      const dueKeys = new Set(due.map(billKey));
      // what was already typed stays, also for a bill that is no longer due (one this voucher itself has settled)
      const bills = [...[...typed.values()].filter((bill) => !dueKeys.has(billKey(bill))), ...due.map((bill) => typed.get(billKey(bill)) || bill)];
      setLine((old) => ({ ...old, bills }));
      if (!bills.length) setMessage('No due bills of this account in these dates');
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  // Paid Amt and TDS fill each other up to the Due Amt (not for a short or an excess payment)
  const setBill = (index, key, value) => setLine((old) => ({
    ...old,
    bills: old.bills.map((bill, position) => {
      if (position !== index) return bill;
      const next = { ...bill, [key]: value };
      if (key === 'isShort' && isOn(value)) next.isExcess = 0;
      if (key === 'isExcess' && isOn(value)) next.isShort = 0;
      const fillsUp = !isOn(next.isShort) && !isOn(next.isExcess) && value !== '';
      const left = (taken) => String(Math.max(round2(num(next.dueAmount) - num(taken)), 0));
      if (key === 'paidAmount' && fillsUp && tdsOf(old) > 0) next.tds = left(value);
      if (key === 'tds' && fillsUp) next.paidAmount = left(value);
      return next;
    }),
  }));

  // ---- the lines
  const startLine = () => { setLine(blankCashLine()); setEditAt(-1); setParty(null); };
  const add = () => {
    setMessage('');
    const problem = cashLineProblem(screen, line);
    if (problem) { setMessage(problem); return; }
    const entry = { ...line, amount: String(amountOf(line)), bills: usedBills(line.bills) };
    setEntries((list) => (editAt >= 0 ? list.map((item, index) => (index === editAt ? entry : item)) : [...list, entry]));
    startLine();
  };
  const editEntry = (index) => {
    const entry = entries[index];
    isJustPicked.current = false;
    // a line that has its TDS keeps it: a blank rate would be asked for again and work the TDS out afresh
    setLine({ ...blankCashLine(), ...entry, tdsRate: entry.tdsRate === '' && num(entry.tdsOnAmount) ? '0' : entry.tdsRate });
    setEditAt(index); setMessage('');
  };
  const removeEntry = (index) => {
    setEntries((list) => list.filter((item, position) => position !== index));
    if (editAt === index) startLine();
    else if (editAt > index) setEditAt(editAt - 1);
  };

  // ---- the voucher
  const clear = () => {
    setHeader({ ...blankCashHeader(), date: todayIso() }); setEntries([]); setLoaded(null); startLine(); setMessage(''); setNotice(''); setDraftKey(newDraftKey());
  };
  const open = async (id, note = '') => {
    try {
      const answer = await accountsApi.voucherEntryOpen(screen, id);
      const saved = answer.header || {};
      setLoaded({ ...answer.voucher, hasBranch: Boolean(saved.branchCode && saved.division), lines: answer.lines, isFromEarlierScreen: Boolean(answer.isFromEarlierScreen), isShownOnly: !answer.header, enteredBy: answer.enteredBy, modifiedBy: answer.modifiedBy, reversal: answer.reversal || null });
      setHeader({
        ...blankCashHeader(), ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== null && value !== undefined)),
        branch: branchValue(saved.branchCode, saved.division), invoiceAmount: saved.invoiceAmount || '', date: day(saved.date || answer.voucher.date),
      });
      setEntries((answer.entries || []).map(shownEntry));
      startLine(); setNotice(''); setMessage(note);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const save = async () => {
    setMessage('');
    if (!entries.length && line.ledgerId) { setMessage('Click Add to put the account in the grid'); return; }
    const body = { header: { ...header, ...branchParts(header.branch) }, entries };
    setIsSaving(true);
    try {
      if (loaded) {
        await accountsApi.voucherEntryModify(screen, loaded.id, body);
        await open(loaded.id, 'Updated');
      } else {
        const { id } = await accountsApi.voucherEntrySave(screen, body);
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
  const POP_UPS = 'Allow pop-ups for this site to print';
  // Dot matrix: the voucher as plain text, 80 columns
  const printDot = async () => {
    try {
      if (!printDotMatrix(await accountsApi.voucherDeskVoucher(loaded.id))) setMessage(POP_UPS);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  // Print advice: one page a party - what was paid (or received), how, and against which bills
  const printAdvice = async () => {
    try {
      const advices = await Promise.all(entries.map(async (entry) => {
        const ledger = await accountsApi.mastersLedger(entry.ledgerId).catch(() => null);
        const first = ledger && (ledger.addresses || [])[0];
        const address = first ? [first.address, first.address2, first.city, first.state, first.pinCode].filter(Boolean).join(', ') : (ledger && ledger.address) || '';
        return {
          isPayment, voucherNumber: loaded.voucherNumber, date: header.date, payBy: header.payBy, chqNo: header.chqNo, chqDate: header.chqDate, bookName: nameOf(header.bookLedgerId), narration: header.narration,
          party: { name: (ledger && ledger.name) || nameOf(entry.ledgerId), address }, amount: amountOf(entry), tds: tdsOf(entry),
          bills: (entry.bills || []).filter((bill) => num(bill.paidAmount) > 0 || num(bill.tds) > 0).map((bill) => ({ billNo: bill.billNo, date: bill.date, billAmount: num(bill.billAmount), tds: num(bill.tds), paidAmount: num(bill.paidAmount) })),
        };
      }));
      if (!advices.length) { setMessage('This voucher has no account line to print an advice for'); return; }
      if (!printAdvices(advices)) setMessage(POP_UPS);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  // Cheque print: Normal, or Not Over an amount
  const printChequeLeaf = (notOver) => {
    const amount = cashTotalsOf(screen, entries).bookTotal || num(loaded.totalAmount);
    const payee = String(header.payTo || '').trim() || nameOf((entries[0] || {}).ledgerId);
    if (!printCheque({ payee, date: header.chqDate || header.date, amount, notOver: num(notOver) })) setMessage(POP_UPS);
    setWindowName('');
  };
  // Cheque reversal: Post undoes the voucher on the reversal date with a second voucher; Delete takes that one out
  const changeReversal = async (date) => {
    setMessage('');
    try {
      if (date === null) await accountsApi.voucherEntryReversalDelete(screen, loaded.id);
      else await accountsApi.voucherEntryReversalPost(screen, loaded.id, { date });
      setWindowName('');
      await open(loaded.id, date === null ? 'Deleted the cheque reversal' : 'Saved the cheque reversal');
      onChanged();
    } catch (error) {
      setMessage('Cheque reversal: ' + errorMessage(error));
      setWindowName('');
    }
  };
  // Reference No and CHQ/DD No are looked up on other vouchers as the box is left: a notice, the voucher can still be saved
  const checkRepeat = async (key) => {
    const value = String(header[key] || '').trim();
    if (!value) return;
    try {
      const answer = await accountsApi.voucherEntryRepeats(screen, { [key]: value, exceptId: loaded ? loaded.id : '' });
      setNotice(answer[key] || '');
    } catch {
      // the check is only a help
    }
  };

  const readSheet = async (file) => {
    setMessage('');
    try {
      const skipped = [];
      const read = [];
      for (const row of await readExcel(file, EXCEL_COLUMNS)) {
        const ledger = ledgerByName(look.ledger, row.account);
        const tdsLedger = row.tdsAccount ? ledgerByName(look.ledger, row.tdsAccount) : null;
        if (!ledger) { skipped.push('row ' + row._row + ' (account "' + row.account + '" not found)'); continue; }
        if (!(num(row.amount) > 0)) { skipped.push('row ' + row._row + ' (no amount)'); continue; }
        if (row.tdsAccount && !tdsLedger) { skipped.push('row ' + row._row + ' (TDS account not found)'); continue; }
        const hasTds = Boolean(tdsLedger && num(row.tdsAmount) > 0);
        read.push({
          ...blankCashLine(), ledgerId: ledger.id, amount: String(num(row.amount)), referenceType: row.docketNo && !hasTds ? 'On Account' : 'None', docketNo: hasTds ? '' : row.docketNo,
          tdsLedgerId: hasTds ? tdsLedger.id : '', tdsAmount: hasTds ? String(num(row.tdsAmount)) : '',
        });
      }
      if (read.length) setEntries((list) => [...list, ...read]);
      setMessage((read.length ? 'Read ' + read.length + ' lines from Excel' : 'Nothing read') + (skipped.length ? ' - skipped ' + skipped.slice(0, 5).join(', ') : ''));
    } catch (error) {
      setMessage('Could not read the Excel: ' + error.message);
    }
  };
  const downloadSample = () => sampleExcel(screen + '_voucher_sample', EXCEL_COLUMNS, EXCEL_EXAMPLE);

  const nameOf = (ledgerId) => (look.ledger.find((ledger) => String(ledger.id) === String(ledgerId)) || {}).name || '';
  // the GST state code of our own branch (the first two characters of its GSTIN)
  const ownBranch = (companyBranches || []).find((branch) => String(branch.branchCode || branch.branch_code || '').toUpperCase() === branchParts(header.branch).branchCode);
  return {
    config, isPayment, look: { ...look, branches: branchChoices(branches.list) }, branchList: branches.list, ownStateCode: String((ownBranch && ownBranch.gstin) || '').slice(0, 2),
    header, setHeaderBox, line, setLineBox, setLine, pickGstin, gstinChoices: party ? gstinChoicesOf(party) : [], party, bookBalance,
    billRange, setBillRange, fetchBills, setBill, entries, editAt, add, editEntry, removeEntry, totals: cashTotalsOf(screen, entries), nameOf,
    loaded, draftKey, message, notice, isSaving, windowName, setWindowName, open, save, remove, clear, print, printDot, printAdvice, printChequeLeaf, changeReversal, checkRepeat, readSheet, downloadSample,
    isDocketOpen: DOCKET_TYPES.includes(line.referenceType),
  };
}
