import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { lookup, todayIso } from '../../ui';
import { printVoucher } from '../../printVoucher';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices, branchParts, branchValue, num } from '../../VoucherEntryParts/voucherEntryBoxes';
import { BANK_GROUPS } from '../remittanceBoxes';
import { BANKER_REPORTS, GST_KEYS, blankClubHeader, blankPosting, clubPostingTotalsOf, clubTotalsOf } from '../clubbingBoxes';
import { printBankerReport } from '../bankerReports';

const asText = (value) => (num(value) ? String(value) : '');
const POP_UPS = 'Allow pop-ups for this site to print';

/** Remittance (Clubbing & Posting): the clubbing (step 1), its posting (step 2) and the banker's papers (step 3). */
export function useRemittanceClubbing() {
  const branches = useMyBranches();
  const [look, setLook] = useState({ ledger: [], books: [] });
  const [club, setClub] = useState(null);
  const [header, setHeader] = useState(() => ({ ...blankClubHeader(), date: todayIso() }));
  // the invoices the Query brought, the ones ticked for the clubbing and the TDS typed on them
  const [invoices, setInvoices] = useState([]);
  const [ticked, setTicked] = useState({});
  const [tds, setTds] = useState({});
  const [posting, setPosting] = useState(blankPosting);
  const [banker, setBanker] = useState({ bankerLedgerId: '', reportType: BANKER_REPORTS[0] });
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const loadLists = async () => {
      const [ledger, books] = await Promise.all([lookup('ledgers'), lookup('ledgers-in?groups=' + encodeURIComponent(BANK_GROUPS))]);
      setLook({ ledger, books });
    };
    loadLists();
  }, []);

  const lines = invoices.filter((bill) => ticked[bill.voucherId]).map((bill) => ({ ...bill, tdsFc: tds[bill.voucherId] || '' }));
  const totals = clubPostingTotalsOf(header, lines, posting);
  const isPosted = Boolean(club && club.voucherId);
  const nameOf = (id) => (look.ledger.find((item) => String(item.id) === String(id)) || {}).name || '';
  const bodyOfClub = () => ({ header: { ...header, ...branchParts(header.branch) }, lines: lines.map((line) => ({ voucherId: line.voucherId, billNo: line.billNo, tdsFc: line.tdsFc })) });

  const setHeaderBox = (key, value) => {
    // another agent: the invoices listed belong to the one before
    if (['partyLedgerId', 'creditorLedgerId'].includes(key)) { setInvoices([]); setTicked({}); setTds({}); }
    setHeader((old) => ({ ...old, [key]: value }));
  };
  const setPostingBox = (key, value) => setPosting((old) => ({ ...old, [key]: value }));
  const setTdsBlock = (block, key, value) => setPosting((old) => ({ ...old, [block]: { ...old[block], [key]: value } }));
  const setGst = (block) => setPosting((old) => ({ ...old, ...Object.fromEntries(Object.entries(block).filter(([key]) => GST_KEYS.some((head) => key.startsWith(head)))) }));

  // ---- step 1
  const runQuery = async () => {
    setMessage('');
    if (!header.partyLedgerId) { setMessage('Select Party'); return; }
    try {
      const found = await accountsApi.remittanceClubbingInvoices({ partyLedgerId: header.partyLedgerId, creditorLedgerId: header.creditorLedgerId, from: header.from, to: header.to, invoiceNo: header.invoiceNo, exceptId: club ? club.id : '' });
      // the invoices already ticked stay in the list, also when the query no longer finds them
      const kept = invoices.filter((bill) => ticked[bill.voucherId] && !found.some((entry) => entry.voucherId === bill.voucherId));
      setInvoices([...kept, ...found]);
      setMessage(found.length ? '' : 'No open foreign-currency invoice of this agent for the query');
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const tick = (voucherId, isTicked) => setTicked((old) => ({ ...old, [voucherId]: isTicked }));
  const setTdsOf = (voucherId, value) => setTds((old) => ({ ...old, [voucherId]: value }));
  const clear = () => { setClub(null); setHeader({ ...blankClubHeader(), date: todayIso() }); setInvoices([]); setTicked({}); setTds({}); setPosting(blankPosting()); setMessage(''); };
  const open = async (id, note = '') => {
    try {
      const answer = await accountsApi.remittanceClubbingOpen(id);
      const saved = answer.header;
      setClub(answer.club);
      setHeader({ ...blankClubHeader(), ...Object.fromEntries(Object.entries(saved).filter(([, value]) => value !== null && value !== undefined)), branch: branchValue(saved.branchCode, saved.division), isRoundOff: saved.isRoundOff ? '1' : '0' });
      setInvoices(answer.lines);
      setTicked(Object.fromEntries(answer.lines.map((line) => [line.voucherId, true])));
      setTds(Object.fromEntries(answer.lines.map((line) => [line.voucherId, asText(line.tdsFc)])));
      const typed = answer.posting;
      setPosting(typed
        ? { ...blankPosting(), ...Object.fromEntries(Object.entries(typed).filter(([, value]) => value !== null && value !== undefined).map(([key, value]) => [key, typeof value === 'number' ? asText(value) : value])),
          gainLossLedgerId: typed.gainLossLedgerId || '', bankLedgerId: typed.bankLedgerId || '', bankChargeLedgerId: typed.bankChargeLedgerId || '', ...Object.fromEntries(GST_KEYS.map((head) => [head + 'LedgerId', typed[head + 'LedgerId'] || ''])),
          tdsReceivable: { ledgerId: typed.tdsReceivable.ledgerId || '', exRate: asText(typed.tdsReceivable.exRate) }, tdsPayable: { ledgerId: typed.tdsPayable.ledgerId || '', exRate: asText(typed.tdsPayable.exRate) } }
        : { ...blankPosting(), date: todayIso(), chqDate: todayIso(), remittedFc: asText(Math.abs(answer.totals.fcAmount)), narration: saved.narration || '' });
      setMessage(note);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const during = async (work) => {
    setMessage(''); setIsBusy(true);
    try { await work(); } catch (error) { setMessage('Not saved: ' + errorMessage(error)); }
    setIsBusy(false);
  };
  const clubInvoices = () => during(async () => {
    if (club) {
      await accountsApi.remittanceClubbingModify(club.id, bodyOfClub());
      await open(club.id, 'Updated');
    } else {
      const made = await accountsApi.remittanceClubbingSave(bodyOfClub());
      await open(made.id, 'Saved - Remittance No ' + made.remittanceNo);
    }
    setRefreshKey((key) => key + 1);
  });
  const removeClub = async () => {
    if (!club || !(await askConfirm({ title: 'Delete remittance', message: 'Delete Remittance No ' + club.remittanceNo + '? Its invoices can be clubbed again.', okLabel: 'Delete', tone: 'danger' }))) return;
    await during(async () => { await accountsApi.remittanceClubbingDelete(club.id); clear(); setMessage('Deleted'); setRefreshKey((key) => key + 1); });
  };

  // ---- step 2
  const post = () => during(async () => {
    if (!club) throw new Error('Club the invoices first');
    if (isPosted) await accountsApi.remittanceClubbingModifyPosting(club.id, { posting });
    else await accountsApi.remittanceClubbingPost(club.id, { posting });
    await open(club.id, isPosted ? 'Updated' : 'Saved');
    setRefreshKey((key) => key + 1);
  });
  const removePosting = async () => {
    if (!isPosted || !(await askConfirm({ title: 'Delete voucher', message: 'Delete voucher ' + club.voucherNumber + '? The clubbing stays; it can be posted again.', okLabel: 'Delete', tone: 'danger' }))) return;
    await during(async () => { await accountsApi.remittanceClubbingDeletePosting(club.id); await open(club.id, 'Deleted'); setRefreshKey((key) => key + 1); });
  };
  const showPreview = async () => {
    setMessage('');
    try {
      setPreview(await accountsApi.remittanceClubbingPreview(club.id, { posting }));
    } catch (error) {
      setMessage('Preview: ' + errorMessage(error));
    }
  };
  const print = async () => {
    try {
      if (!printVoucher(await accountsApi.voucherDeskVoucher(club.voucherId))) setMessage(POP_UPS);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };

  // ---- step 3
  const printBanker = () => {
    setMessage('');
    if (!club) { setMessage('Banker reports need a clubbed remittance - open one, or club the invoices first'); return; }
    if (!banker.bankerLedgerId) { setMessage('Select Banker'); return; }
    const paper = { remittanceNo: club.remittanceNo, date: header.date, agentName: nameOf(header.partyLedgerId), bankerName: nameOf(banker.bankerLedgerId), lines, totals: clubTotalsOf(header, lines) };
    if (!printBankerReport(banker.reportType, paper)) setMessage(POP_UPS);
  };

  return {
    look: { ...look, branches: branchChoices(branches.list) }, club, isPosted, header, setHeaderBox, invoices, ticked, tick, tds, setTdsOf, lines, totals, posting, setPostingBox, setTdsBlock, setGst,
    banker, setBanker, preview, setPreview, message, isBusy, refreshKey, runQuery, clubInvoices, removeClub, clear, open, post, removePosting, showPreview, print, printBanker,
  };
}
