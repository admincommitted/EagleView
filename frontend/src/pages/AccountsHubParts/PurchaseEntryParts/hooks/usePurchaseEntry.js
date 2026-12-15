import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { accountsApi } from '../../accountsApi';
import { inr, lookup, todayIso } from '../../ui';
import { claimDocs, ledgerByName, newDraftKey, readExcel, sampleExcel } from '../../extras';
import { printVoucher } from '../../printVoucher';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { STATES } from '../../MastersDeskParts/mastersData';
import { isOn } from '../../MastersDeskParts/sections/MasterCrud';
import { INR, branchChoices, branchParts, branchValue, num, round2 } from '../../VoucherEntryParts/voucherEntryBoxes';
import { lockedGstHeads } from '../../VoucherEntryParts/sections/EntryParts';
import {
  BILL, CREDIT_NOTE, GST_KEYS, PURCHASE_SCREENS, blankHeader, blankLine, blankTds, lineAmount, purchaseLineProblem, purchaseTotalsOf, tdsAmountOf, tradeGstOf,
} from '../purchaseEntryBoxes';

const CREDITOR_GROUPS = 'Sundry Creditors';
const DUE_DAYS = 30;
const DAY_MS = 86400000;
const TRADE_EXCEL = [
  { key: 'charge', label: 'Charge', aliases: ['charge name', 'particulars'] }, { key: 'docketNo', label: 'Docket No', aliases: ['job no', 'docket', 'job'] },
  { key: 'quantity', label: 'Quantity', aliases: ['qty'] }, { key: 'rate', label: 'Rate' }, { key: 'currency', label: 'Currency', aliases: ['curr'] }, { key: 'exRate', label: 'ExRate', aliases: ['ex rate', 'ex.rate', 'roe'] },
  { key: 'narration', label: 'Narration', aliases: ['remarks'] },
];
const TRADE_EXAMPLE = [['AIR FREIGHT', 'DEL/AE/001', 1, 25000, 'INR', 1, 'MAWB 176-12345675'], ['TERMINAL HANDLING', 'DEL/AE/001', 1, 1800, 'INR', 1, '']];
const NON_TRADE_EXCEL = [
  { key: 'account', label: 'Account Name', aliases: ['account', 'ledger', 'expense'] }, { key: 'quantity', label: 'Quantity', aliases: ['qty'] }, { key: 'rate', label: 'Rate' },
  { key: 'sac', label: 'SAC' }, { key: 'docketNo', label: 'Docket No', aliases: ['job no', 'docket', 'job'] },
];
const NON_TRADE_EXAMPLE = [['OFFICE RENT', 1, 50000, '997212', ''], ['PRINTING & STATIONERY', 2, 450, '998912', '']];

const day = (value) => (value ? String(value).slice(0, 10) : '');
// a day so many days on; nothing while the date is still being typed
const addDays = (isoDay, days) => {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(String(isoDay)) ? Date.parse(isoDay + 'T00:00:00Z') : NaN;
  return Number.isNaN(time) ? '' : new Date(time + days * DAY_MS).toISOString().slice(0, 10);
};
const yesNo = (value) => (isOn(value) ? '1' : '0');
const asText = (value) => (num(value) ? String(value) : '');
const stateNameOf = (code) => (STATES.find(([stateCode]) => stateCode === String(code)) || [])[1] || '';
const stateCodeOf = (name) => (STATES.find(([, stateName]) => stateName.toLowerCase() === String(name || '').trim().toLowerCase()) || [])[0] || '';
const sameName = (left, right) => String(left || '').trim().toLowerCase() === String(right || '').trim().toLowerCase();

// the GSTIN and state an address (or, without one, the account itself) fills: the state is that of the GSTIN, else the
// one named in the master
export const gstPlaceOf = (row, party) => {
  const partyGstin = String(row.gstin || party.gstin || '').toUpperCase();
  const code = String(row.gstStateCode || '').trim();
  const stateCode = (code && code.padStart(2, '0')) || partyGstin.slice(0, 2) || stateCodeOf(row.state || party.state);
  return { partyGstin, stateCode, stateName: stateNameOf(stateCode) || row.state || party.state || '' };
};
// the party's addresses as the Address box offers them
export const addressesOf = (party) => {
  if (!party) return [];
  const rows = (party.addresses || []).length ? party.addresses : [{ address: party.address, city: party.city, state: party.state, gstin: party.gstin }];
  return rows.map((row) => ({ text: [row.address, row.address2, row.city].filter(Boolean).join(', ').slice(0, 250), ...gstPlaceOf(row, party) })).filter((row) => row.text);
};

// a saved line as the boxes show it: numbers as text, a zero left blank
const shownLine = (screen, saved) => ({
  ...blankLine(screen), ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => [key, typeof value === 'number' ? String(value) : value])),
  ...Object.fromEntries(['gstRate', ...GST_KEYS.flatMap((head) => [head + 'Amount', head + 'Rate'])].filter((key) => !num(saved[key])).map((key) => [key, ''])),
  ...Object.fromEntries(['isHold', 'isMaster', 'isHbl', 'isFc'].filter((key) => key in saved).map((key) => [key, yesNo(saved[key])])),
});
const shownTds = (tds) => ({ ledgerId: (tds && tds.ledgerId) || '', onAmount: asText(tds && tds.onAmount), rate: asText(tds && tds.rate), amount: asText(tds && tds.amount) });

/** One purchase screen: the bill's boxes, the line being typed, the lines added, Save / Modify / Delete. */
export function usePurchaseEntry({ screen, onChanged, onOtherScreen }) {
  const { isTrade, isRcm } = PURCHASE_SCREENS[screen];
  const branches = useMyBranches();
  const companyBranches = useWorkspaceStore((state) => state.branches);
  const [look, setLook] = useState({ ledger: [], costcentre: [], creditors: [], charges: [], items: [], tax: {} });
  const [kind, setKind] = useState(BILL);
  const [header, setHeader] = useState(() => ({ ...blankHeader(), date: todayIso() }));
  const [line, setLine] = useState(() => blankLine(screen));
  const [lines, setLines] = useState([]);
  const [editAt, setEditAt] = useState(-1);
  const [loaded, setLoaded] = useState(null);
  const [party, setParty] = useState(null);
  const [vendorBills, setVendorBills] = useState([]);
  // counts the bills opened here: the party's bills are read again, a credit note just saved changes what is open on them
  const [openRound, setOpenRound] = useState(0);
  const [costSheet, setCostSheet] = useState(null);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [windowName, setWindowName] = useState('');
  const [draftKey, setDraftKey] = useState(newDraftKey);
  // TDS On Amt follows the lines until it is typed; a saved bill keeps what it was saved with
  const [tdsFollows, setTdsFollows] = useState([true, true]);
  // the party of a bill just opened is already in the boxes: its defaults are not filled in again
  const keepsParty = useRef(false);
  const shownParty = useRef('');

  useEffect(() => {
    const loadLists = async () => {
      const safely = async (read, otherwise) => { try { return await read(); } catch { return otherwise; } };
      const [ledger, costcentre, creditors, charges, items, tax] = await Promise.all([
        lookup('ledgers'), lookup('costcentres'), lookup('ledgers-in?groups=' + encodeURIComponent(CREDITOR_GROUPS)),
        isTrade ? safely(() => accountsApi.gstCharges(), []) : [], isTrade ? [] : safely(() => accountsApi.hubMasterRows('items'), []), safely(() => accountsApi.voucherDeskTaxLedgers(), {}),
      ]);
      setLook({ ledger, costcentre, creditors, charges, items, tax });
    };
    loadLists();
  }, [isTrade]);

  const ownBranch = (companyBranches || []).find((branch) => String(branch.branchCode || branch.branch_code || '').toUpperCase() === branchParts(header.branch).branchCode);
  const ownStateCode = String((ownBranch && ownBranch.gstin) || '').slice(0, 2);
  const addresses = addressesOf(party);
  const isUnregistered = Boolean(party && Number(party.isUnregistered));
  const gstCase = { isRcm, isUnregistered, sez: header.sez, partyStateCode: header.stateCode, ownStateCode };
  // a Non Trade line: inside our own state SGST + CGST are open, outside it (and for an SEZ supply) IGST
  const lockedGst = isTrade ? [] : header.sez ? ['sgst', 'cgst'] : lockedGstHeads(ownStateCode, header.stateCode);

  // ---- the party: its addresses, GSTIN and state, its TDS, and (for a credit note) its bills
  useEffect(() => {
    setParty(null); setVendorBills([]);
    shownParty.current = String(header.partyLedgerId || '');
    if (!header.partyLedgerId) return undefined;
    let isCurrent = true;
    const wasOpened = keepsParty.current;
    keepsParty.current = false;
    const loadParty = async () => {
      try {
        const ledger = await accountsApi.mastersLedger(header.partyLedgerId);
        if (!isCurrent) return;
        if (Number(ledger.isUnregistered) && !isRcm && !wasOpened) {
          setHeader((old) => ({ ...old, partyLedgerId: '' }));
          setMessage('You have selected Un-Registered Vendor. Please select RCM to book.');
          return;
        }
        setParty(ledger);
        if (wasOpened) return;
        // the first address of the party; one without an address in the master still brings its GSTIN and state
        const first = addressesOf(ledger)[0] || { text: '', ...gstPlaceOf({}, ledger) };
        setHeader((old) => ({ ...old, address: first.text, partyGstin: first.partyGstin, stateName: first.stateName, stateCode: first.stateCode }));
        const tds = await accountsApi.voucherEntryTdsRate({ ledgerId: header.partyLedgerId, date: header.date }).catch(() => null);
        if (!isCurrent || !tds) return;
        setNotice(tds.rate ? 'TDS ' + (tds.section || '') + ' @ ' + tds.rate + '%' + (tds.note ? ' - ' + tds.note : '') : '');
        if (tds.rate) setHeader((old) => ({ ...old, tds: [{ ...old.tds[0], rate: String(tds.rate), ledgerId: old.tds[0].ledgerId || tds.tdsLedgerId || look.tax.tdsPayable || '' }, old.tds[1]] }));
      } catch {
        // the boxes stay open for typing
      }
    };
    loadParty();
    return () => { isCurrent = false; };
  }, [header.partyLedgerId]); // eslint-disable-line react-hooks/exhaustive-deps
  const wantsBills = kind === CREDIT_NOTE && Boolean(header.partyLedgerId);
  useEffect(() => {
    if (!wantsBills) return undefined;
    let isCurrent = true;
    const loadBills = async () => {
      try { const bills = await accountsApi.purchaseDeskVendorBills(header.partyLedgerId); if (isCurrent) setVendorBills(bills); } catch { /* the list stays empty */ }
    };
    loadBills();
    return () => { isCurrent = false; };
  }, [wantsBills, header.partyLedgerId, openRound]);

  // ---- TDS On Amt follows the taxable total of the lines until it is typed
  const taxable = purchaseTotalsOf(screen, header, lines).taxable;
  useEffect(() => {
    setHeader((old) => {
      const tds = old.tds.map((row, index) => {
        if (!tdsFollows[index] || !num(row.rate)) return row;
        const next = { ...row, onAmount: taxable ? String(taxable) : '' };
        return { ...next, amount: tdsAmountOf(next) };
      });
      return tds.every((row, index) => row === old.tds[index]) ? old : { ...old, tds };
    });
  }, [taxable, tdsFollows, header.tds[0].rate, header.tds[1].rate]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the bill's boxes
  const headerWith = (old, key, value) => {
    const next = { ...old, [key]: value };
    if (key === 'partyLedgerId') Object.assign(next, { address: '', partyGstin: '', stateName: '', stateCode: '', previousVoucherId: '', previousInvoiceNo: '', previousInvoiceDate: '', tds: [blankTds(), blankTds()], hasTds2: '0', tdsReceivable: blankTds() });
    if (key === 'invoiceDate' && value && kind === BILL && !old.dueDate) next.dueDate = addDays(value, DUE_DAYS);
    if (key === 'isWithoutPrevious' && isOn(value)) Object.assign(next, { previousVoucherId: '', previousInvoiceNo: '', previousInvoiceDate: '' });
    return next;
  };
  const setHeaderBox = (key, value) => {
    if (key === 'partyLedgerId') { setTdsFollows([true, true]); setNotice(''); }
    setHeader((old) => headerWith(old, key, value));
  };
  const pickAddress = (text) => {
    const picked = addresses.find((address) => address.text === text);
    setHeader((old) => ({ ...old, address: text || '', ...(picked ? { partyGstin: picked.partyGstin, stateName: picked.stateName, stateCode: picked.stateCode } : {}) }));
  };
  const pickPrevious = (id) => {
    const bill = vendorBills.find((row) => String(row.id) === String(id));
    setHeader((old) => ({ ...old, previousVoucherId: id || '', previousInvoiceNo: bill ? bill.billNo || bill.voucherNumber : '', previousInvoiceDate: bill ? day(bill.billDate || bill.date) : '' }));
  };
  const setTdsBox = (index, key, value) => {
    if (key === 'onAmount') setTdsFollows((old) => old.map((follows, position) => (position === index ? false : follows)));
    setHeader((old) => ({ ...old, tds: old.tds.map((row, position) => {
      if (position !== index) return row;
      const next = { ...row, [key]: value };
      return key === 'amount' || key === 'ledgerId' ? next : { ...next, amount: tdsAmountOf(next) };
    }) }));
  };
  // TDS the vendor keeps back on what it owes us: On Amt x Rate, to the rupee, unless the amount itself is typed
  const setReceivableBox = (key, value) => setHeader((old) => {
    const next = { ...old.tdsReceivable, [key]: value };
    return { ...old, tdsReceivable: key === 'amount' || key === 'ledgerId' ? next : { ...next, amount: tdsAmountOf(next) } };
  });
  const checkRepeat = async () => {
    if (!header.invoiceNo || !header.partyLedgerId) return;
    try {
      const repeats = await accountsApi.purchaseEntryRepeats(screen, { invoiceNo: header.invoiceNo, partyLedgerId: header.partyLedgerId, kind, exceptId: loaded ? loaded.id : '' });
      if (repeats.invoiceNo) setMessage(repeats.invoiceNo);
    } catch {
      // Save checks it again
    }
  };

  // ---- the line being typed
  // a Trade line: its GST is worked out from the GST rate of its charge; a Non Trade line: from the % typed per head
  const withGst = (next) => {
    const amount = lineAmount(next);
    if (isTrade) return { ...next, ...tradeGstOf({ ...gstCase, amount, gstRate: next.gstRate }) };
    return { ...next, ...Object.fromEntries(GST_KEYS.filter((head) => num(next[head + 'Rate'])).map((head) => [head + 'Amount', String(round2(amount * num(next[head + 'Rate']) / 100))])) };
  };
  const setLineBox = (key, value) => setLine((old) => {
    const next = { ...old, [key]: value };
    if (key === 'currency') Object.assign(next, { exRate: value === INR ? '1' : '', ...(value === INR ? { isFc: '0' } : {}) });
    if (key === 'chargeKind') Object.assign(next, { chargeName: '', ledgerId: '', gstRate: '' });
    if (key === 'chargeName') Object.assign(next, { ledgerId: '', gstRate: '' });
    if (key === 'isMaster' && !isOn(value)) next.basis = '';
    return ['quantity', 'rate', 'exRate', 'currency', 'chargeKind', 'chargeName'].includes(key) ? withGst(next) : next;
  });
  const pickCharge = (charge) => setLine((old) => withGst({
    ...old, chargeName: charge.chargeName, ledgerId: charge.expenseLedgerId || '', sac: charge.sacCode || old.sac, gstRate: asText(charge.gstRate),
    sgstLedgerId: charge.sgstInLedgerId || '', cgstLedgerId: charge.cgstInLedgerId || '', igstLedgerId: charge.igstInLedgerId || '',
  }));
  const pickItem = (item) => setLine((old) => {
    const isOtherState = Boolean(header.sez) || (Boolean(header.stateCode) && Boolean(ownStateCode) && header.stateCode !== ownStateCode);
    const rate = num(item.gstRate);
    const half = rate ? String(round2(rate / 2)) : '';
    return withGst({
      ...old, itemName: item.itemName, ledgerId: item.ledgerId || old.ledgerId, sac: item.sacCode || old.sac,
      sgstLedgerId: isOtherState ? '' : item.sgstInLedgerId || '', cgstLedgerId: isOtherState ? '' : item.cgstInLedgerId || '', igstLedgerId: isOtherState ? item.igstInLedgerId || '' : '',
      sgstRate: isOtherState ? '' : half, cgstRate: isOtherState ? '' : half, igstRate: isOtherState && rate ? String(rate) : '',
      sgstAmount: '', cgstAmount: '', igstAmount: '',
      sgstOutLedgerId: isRcm && !isOtherState ? item.sgstOutLedgerId || '' : '', cgstOutLedgerId: isRcm && !isOtherState ? item.cgstOutLedgerId || '' : '', igstOutLedgerId: isRcm && isOtherState ? item.igstOutLedgerId || '' : '',
    });
  });

  // ---- Provisional Cost Sheet: what the docket is expected to cost (its quotation / contract, charge rules, costs
  // booked); the charges ticked there come into the grid at their buy rate
  const openCostSheet = async () => {
    const jobNo = String(line.docketNo || '').trim();
    setMessage('');
    if (!jobNo) { setMessage('Enter the Docket No first'); return; }
    try {
      const sheet = await accountsApi.gstInvoiceProvisional(jobNo);
      setCostSheet({ jobNo, source: sheet.source, lines: (sheet.lines || []).filter((row) => num(row.buyRate) > 0) });
    } catch (error) {
      setMessage('Provisional Cost Sheet: ' + errorMessage(error));
    }
  };
  const addSheetLines = (rows) => {
    const added = rows.map((row) => {
      const charge = look.charges.find((entry) => sameName(entry.chargeName, row.charge));
      const currency = String(row.currency || INR).toUpperCase();
      return withGst({
        ...blankLine(screen), chargeKind: charge && charge.chargeType === 'Reimbursable' ? 'Other' : 'Service', chargeName: charge ? charge.chargeName : String(row.charge || '').slice(0, 100),
        ledgerId: (charge && charge.expenseLedgerId) || '', sac: (charge && charge.sacCode) || String(row.sac || '').slice(0, 6), gstRate: asText(charge ? charge.gstRate : row.gstRate),
        sgstLedgerId: (charge && charge.sgstInLedgerId) || '', cgstLedgerId: (charge && charge.cgstInLedgerId) || '', igstLedgerId: (charge && charge.igstInLedgerId) || '',
        currency, exRate: currency === INR ? '1' : String(num(row.exRate) || ''), quantity: String(num(row.qty) || 1), rate: String(num(row.buyRate)), docketNo: costSheet.jobNo,
      });
    });
    if (added.length) setLines((list) => [...list, ...added]);
    const unmatched = added.filter((row) => !row.ledgerId).length;
    setMessage(added.length ? 'Added ' + added.length + ' charges from the Provisional Cost Sheet' + (unmatched ? ' - ' + unmatched + ' have no Expense Head: Edit and pick the charge' : '') : '');
    setCostSheet(null);
  };

  // ---- the lines
  const startLine = () => { setLine(blankLine(screen)); setEditAt(-1); };
  const put = (isChange) => {
    setMessage('');
    if (isChange && editAt < 0) { setMessage('Click Edit on a line of the grid first'); return; }
    // a head that is switched off carries nothing into the grid
    const kept = { ...line, ...Object.fromEntries(lockedGst.flatMap((head) => ['LedgerId', 'Rate', 'Amount', 'OutLedgerId'].map((part) => [head + part, '']))) };
    const problem = purchaseLineProblem(screen, kept);
    if (problem) { setMessage(problem); return; }
    setLines((list) => (isChange ? list.map((item, index) => (index === editAt ? kept : item)) : [...list, kept]));
    // the next charge is usually for the same docket
    setLine({ ...blankLine(screen), ...(isTrade ? { docketNo: line.docketNo, chargeKind: line.chargeKind } : {}) });
    setEditAt(-1);
  };
  const editLine = (index) => { setLine({ ...blankLine(screen), ...lines[index] }); setEditAt(index); setMessage(''); };
  const removeLine = (index) => {
    setLines((list) => list.filter((item, position) => position !== index));
    if (editAt === index) startLine();
    else if (editAt > index) setEditAt(editAt - 1);
  };

  // ---- the bill
  const startNew = (nextKind = kind) => {
    setKind(nextKind); setHeader({ ...blankHeader(), date: todayIso() }); setLines([]); setLoaded(null); setParty(null); setVendorBills([]); startLine();
    setMessage(''); setNotice(''); setTdsFollows([true, true]); setDraftKey(newDraftKey());
  };
  const open = async (id, note = '') => {
    try {
      const answer = await accountsApi.purchaseEntryOpen(screen, id);
      if (answer.screen && answer.screen !== screen) { onOtherScreen(answer.screen, id); return; }
      const saved = answer.header || {};
      const tds = saved.tds || [];
      keepsParty.current = Boolean(saved.partyLedgerId) && String(saved.partyLedgerId) !== shownParty.current;
      setKind(answer.kind === CREDIT_NOTE ? CREDIT_NOTE : BILL);
      setLoaded({ ...answer.voucher, isFromEarlierScreen: Boolean(answer.isFromEarlierScreen), postedLines: answer.postedLines || [], enteredBy: answer.enteredBy, modifiedBy: answer.modifiedBy });
      setHeader({
        ...blankHeader(), ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== null && value !== undefined)),
        branch: branchValue(saved.branchCode, saved.division), date: day(saved.date || answer.voucher.date), invoiceAmount: asText(saved.invoiceAmount),
        isWithoutPrevious: yesNo(saved.isWithoutPrevious), hasTds2: yesNo(saved.hasTds2), isRoundOff: yesNo(saved.isRoundOff), tds: [shownTds(tds[0]), shownTds(tds[1])],
        discount: asText(saved.discount), tdsReceivable: shownTds(saved.tdsReceivable),
      });
      setLines((answer.lines || []).map((saved_) => shownLine(screen, saved_)));
      setTdsFollows([false, false]); startLine(); setNotice(''); setMessage(note); setOpenRound((round) => round + 1);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const save = async () => {
    setMessage('');
    if (!lines.length && (line.chargeName || line.ledgerId)) { setMessage('Click Add to put the line in the grid'); return; }
    const body = { kind, header: { ...header, ...branchParts(header.branch), tds: isOn(header.hasTds2) ? header.tds : [header.tds[0]] }, lines };
    setIsSaving(true);
    try {
      if (loaded) {
        await accountsApi.purchaseEntryModify(screen, loaded.id, body);
        await open(loaded.id, 'Updated');
      } else {
        const { id } = await accountsApi.purchaseEntrySave(screen, body);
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
      startNew(); setMessage('Deleted'); onChanged();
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

  // ---- Read Excel: charges (Trade) or expense accounts (Non Trade), one row a line
  const readSheet = async (file) => {
    setMessage('');
    try {
      const skipped = [];
      const read = [];
      for (const row of await readExcel(file, isTrade ? TRADE_EXCEL : NON_TRADE_EXCEL)) {
        const at = 'row ' + row._row;
        if (!(num(row.quantity) > 0) || !(num(row.rate) > 0)) { skipped.push(at + ' (no Quantity or Rate)'); continue; }
        const filled = { ...blankLine(screen), quantity: String(num(row.quantity)), rate: String(num(row.rate)), docketNo: String(row.docketNo || '').trim() };
        if (isTrade) {
          const charge = look.charges.find((entry) => sameName(entry.chargeName, row.charge));
          const currency = String(row.currency || '').trim().toUpperCase();
          if (!charge) { skipped.push(at + ' (charge "' + row.charge + '" is not in GST Charges)'); continue; }
          if (!currency || !(num(row.exRate) > 0)) { skipped.push(at + ' (Currency and ExRate may not be blank)'); continue; }
          if (!filled.docketNo) { skipped.push(at + ' (no Docket No)'); continue; }
          read.push(withGst({
            ...filled, chargeKind: charge.chargeType === 'Reimbursable' ? 'Other' : 'Service', chargeName: charge.chargeName, ledgerId: charge.expenseLedgerId || '', sac: charge.sacCode || '', gstRate: asText(charge.gstRate),
            sgstLedgerId: charge.sgstInLedgerId || '', cgstLedgerId: charge.cgstInLedgerId || '', igstLedgerId: charge.igstInLedgerId || '', currency, exRate: currency === INR ? '1' : String(num(row.exRate)),
            narration: String(row.narration || '').slice(0, 250),
          }));
        } else {
          const ledger = ledgerByName(look.ledger, row.account);
          if (!ledger) { skipped.push(at + ' ("' + row.account + '" not found)'); continue; }
          read.push({ ...filled, ledgerId: ledger.id, sac: String(row.sac || '').replace(/\D/g, '').slice(0, 6) });
        }
      }
      if (read.length) setLines((list) => [...list, ...read]);
      setMessage((read.length ? 'Read ' + read.length + ' lines from Excel' : 'Nothing read') + (skipped.length ? ' - skipped ' + skipped.slice(0, 5).join(', ') : ''));
    } catch (error) {
      setMessage('Could not read the Excel: ' + error.message);
    }
  };
  const downloadSample = () => (isTrade ? sampleExcel('trade_invoice_sample', TRADE_EXCEL, TRADE_EXAMPLE) : sampleExcel('non_trade_invoice_sample', NON_TRADE_EXCEL, NON_TRADE_EXAMPLE));

  // ---- Read OCR: the vendor's bill (PDF or photo) fills Invoice No, the dates, the party and the charges it can match
  const readBill = async (file) => {
    if (!file) return;
    setMessage(''); setIsReading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const result = await accountsApi.purchaseDeskReadBill(formData);
      const bill = result.data || {};
      const vendor = result.vendor && look.creditors.find((ledger) => String(ledger.id) === String(result.vendor.id));
      setHeader((old) => ({
        ...old, ...(vendor && !old.partyLedgerId ? { partyLedgerId: vendor.id } : {}), invoiceNo: String(bill.invoiceNo || old.invoiceNo).slice(0, 16), invoiceDate: day(bill.invoiceDate) || old.invoiceDate,
        dueDate: day(bill.dueDate) || old.dueDate || (bill.invoiceDate ? addDays(day(bill.invoiceDate), DUE_DAYS) : ''),
      }));
      const read = (bill.lines || []).filter((row) => num(row.amount) > 0).map((row) => {
        const charge = look.charges.find((entry) => sameName(entry.chargeName, row.charge) || sameName(entry.chargeName, row.description));
        return withGst({
          ...blankLine(screen), chargeKind: charge && charge.chargeType === 'Reimbursable' ? 'Other' : 'Service', chargeName: charge ? charge.chargeName : String(row.charge || row.description || '').slice(0, 100),
          ledgerId: (charge && charge.expenseLedgerId) || row.expenseLedgerId || '', sac: (charge && charge.sacCode) || String(row.sac || '').slice(0, 6), gstRate: asText(charge ? charge.gstRate : row.gstRate),
          rate: String(num(row.amount)), docketNo: String(bill.jobNo || '').slice(0, 50), narration: String(row.description || '').slice(0, 250),
        });
      });
      if (read.length) setLines(read);
      const unmatched = read.filter((row) => !row.ledgerId).length;
      const warnings = [...(result.warnings || []), ...(unmatched ? [unmatched + ' charge(s) have no Expense Head - Edit and pick the charge'] : []), ...(read.some((row) => !row.docketNo) ? ['Docket No not found - Edit and enter it'] : [])];
      setMessage('Read the bill' + (bill.total ? ' (total ' + inr(bill.total) + ')' : '') + ' - check every box before Save' + (warnings.length ? '. ' + warnings.slice(0, 3).join('; ') : ''));
    } catch (error) {
      setMessage('Could not read the bill: ' + errorMessage(error));
    }
    setIsReading(false);
  };

  const nameOf = (list, id) => (list.find((item) => String(item.id) === String(id)) || {}).name || '';
  return {
    screen, kind, look: { ...look, branches: branchChoices(branches.list) }, ownStateCode, lockedGst, header, setHeaderBox, setTdsBox, setReceivableBox, costSheet, setCostSheet, openCostSheet, addSheetLines, pickAddress, pickPrevious, checkRepeat, addresses, vendorBills, party, isUnregistered,
    line, setLine, setLineBox, pickCharge, pickItem, lines, editAt, add: () => put(false), submit: () => put(true), editLine, removeLine, totals: purchaseTotalsOf(screen, header, lines),
    ledgerName: (id) => nameOf(look.ledger, id), costCentreName: (id) => nameOf(look.costcentre, id),
    loaded, draftKey, message, notice, isSaving, isReading, windowName, setWindowName, startNew, open, save, remove, print, readSheet, downloadSample, readBill,
  };
}
