import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { accountsApi } from '../../accountsApi';
import { fyStart, lookup } from '../../ui';
import { printVoucher } from '../../printVoucher';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices, branchParts, branchValue, num, round2 } from '../../VoucherEntryParts/voucherEntryBoxes';
import { addressesOf, gstPlaceOf } from '../../PurchaseEntryParts/hooks/usePurchaseEntry';
import { ACCOUNT_KEYS, PARTY_TYPES, blankHeader, blankTop, csrTotalsOf, emptyGst, freightGstOf, periodOf } from '../csrPostingBoxes';

const asText = (value) => (num(value) ? String(value) : '');
const isOn = (value) => Boolean(Number(value));
const sumOf = (rows, key) => round2(rows.reduce((total, row) => total + num(row[key]), 0));
const POP_UPS = 'Allow pop-ups for this site to print';
export const UNPOSTED = 'unposted';

/**
 * CSR Posting: the parties of a fortnight; the CSRs of the party picked - the posted ones and the AWBs not posted
 * yet; the AWBs and the boxes of the one picked; Post / Print / Delete.
 */
export function useCsrPosting() {
  const branches = useMyBranches();
  const companyBranches = useWorkspaceStore((state) => state.branches);
  const [look, setLook] = useState({ ledger: [] });
  const [tdsParties, setTdsParties] = useState([]);
  const [top, setTop] = useState(blankTop);
  // what the server answered for the party type and fortnight: the parties with their AWBs and the accounts to offer
  const [data, setData] = useState(null);
  const [partyKey, setPartyKey] = useState('');
  // the row picked under "CSR Status": a posted CSR (its id) or the AWBs not posted yet
  const [statusKey, setStatusKey] = useState('');
  const [ticked, setTicked] = useState({});
  const [header, setHeader] = useState(blankHeader);
  // the posted CSR on the screen, with the AWBs as they were posted
  const [posting, setPosting] = useState(null);
  const [postedAwbs, setPostedAwbs] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  // a new CSR brings the first address of the party's account; a posted CSR opened keeps the one it was posted with
  const keepsAddress = useRef(false);

  useEffect(() => {
    const loadLists = async () => {
      setLook({ ledger: await lookup('ledgers') });
      try {
        setTdsParties(await accountsApi.hubMasterRows('tdsparty'));
      } catch {
        // without the TDS Party master the name is typed
      }
    };
    loadLists();
  }, []);

  const period = periodOf(top.month, top.fortnight, fyStart());
  const party = data ? data.parties.find((entry) => entry.partyKey === partyKey) || null : null;
  const isPosted = Boolean(posting);
  const isAirline = top.partyType === PARTY_TYPES[0];
  // the rows under "CSR Status": each posted CSR by its voucher no, then the AWBs waiting to be posted
  const statusRows = party
    ? [...party.postings.map((row) => ({ key: String(row.id), label: row.voucherNumber, awbCount: row.awbCount, posting: row })), ...(party.unpostedCount ? [{ key: UNPOSTED, label: 'UnPosted', awbCount: party.unpostedCount, posting: null }] : [])]
    : [];
  const awbs = isPosted ? postedAwbs : party && statusKey === UNPOSTED ? party.awbs.filter((awb) => !awb.postingId) : [];
  const picked = isPosted ? postedAwbs : awbs.filter((awb) => ticked[awb.id]);
  const totalPrepaid = sumOf(picked, 'prepaid');
  const totals = csrTotalsOf(header, totalPrepaid);
  const ownBranch = (companyBranches || []).find((branch) => String(branch.branchCode || branch.branch_code || '').toUpperCase() === branchParts(top.branch).branchCode);
  const ownStateCode = String((ownBranch && ownBranch.gstin) || '').slice(0, 2);

  const forgetCsr = () => { setStatusKey(''); setTicked({}); setPosting(null); setPostedAwbs([]); setPreview(null); };
  const forgetParty = () => { setPartyKey(''); setAddresses([]); forgetCsr(); };
  const loadParties = async (partyType, wantedPeriod) => {
    const answer = await accountsApi.csrPostingParties({ partyType, period: wantedPeriod });
    setData(answer);
    return answer;
  };
  // the party type or the fortnight changed: its parties are listed, the boxes start again
  useEffect(() => {
    forgetParty(); setData(null); setHeader(blankHeader());
    if (!top.partyType || !period) return undefined;
    let isCurrent = true;
    const load = async () => {
      setMessage('');
      try {
        const answer = await accountsApi.csrPostingParties({ partyType: top.partyType, period });
        if (isCurrent) setData(answer);
      } catch (error) {
        if (isCurrent) setMessage(errorMessage(error));
      }
    };
    load();
    return () => { isCurrent = false; };
  }, [top.partyType, period]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the party's account: its addresses, and the first one with its GSTN and state
  useEffect(() => {
    setAddresses([]);
    if (!header.partyLedgerId) return undefined;
    let isCurrent = true;
    const keeps = keepsAddress.current;
    keepsAddress.current = false;
    const loadAccount = async () => {
      try {
        const ledger = await accountsApi.mastersLedger(header.partyLedgerId);
        if (!isCurrent) return;
        const list = addressesOf(ledger);
        setAddresses(list);
        if (keeps) return;
        const first = list[0] || { text: '', ...gstPlaceOf({}, ledger) };
        setHeader((old) => ({ ...old, address: first.text, partyGstin: first.partyGstin, stateName: first.stateName, stateCode: first.stateCode }));
      } catch {
        // the account opens without its addresses; they can be typed in the master
      }
    };
    loadAccount();
    return () => { isCurrent = false; };
  }, [header.partyLedgerId]);

  // ---- the GST on the freight works itself out, as on iCAFFE, while its tick is off (the tick opens the boxes for
  // typing): the rate of the freight charge on Total Prepaid less Freight Difference, IGST for a party of another state
  const freightGstRate = data ? num(data.freightGstRate) : 0;
  const isNewCsr = statusKey === UNPOSTED;
  useEffect(() => {
    if (!isNewCsr || isOn(header.isGst) || !freightGstRate || !header.stateCode || !ownStateCode) return;
    setHeader((old) => ({ ...old, ...freightGstOf(totalPrepaid, old.freightDifference, freightGstRate, old.stateCode !== ownStateCode) }));
  }, [isNewCsr, header.isGst, freightGstRate, header.stateCode, ownStateCode, totalPrepaid, header.freightDifference]);

  const setTopBox = (key, value) => setTop((old) => ({ ...old, [key]: value }));
  // the TDS rate the TDS Party master keeps for a party, '' when it has none
  const rateOfTdsParty = (name) => {
    const found = tdsParties.find((entry) => String(entry.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase());
    return found && num(found.rate) ? String(found.rate) : '';
  };
  const setHeaderBox = (key, value) => setHeader((old) => {
    const next = { ...old, [key]: value };
    // a TDS tick turned on or off starts its boxes again; so does the tick of the GST on the due-agent charges
    if (key === 'isTdsOnComm') Object.assign(next, { tdsCommOn: '', tdsCommRate: '' });
    if (key === 'isTdsOnContract') Object.assign(next, { tdsContractOn: '', tdsContractRate: isOn(value) ? rateOfTdsParty(old.tdsParty) : '' });
    if (key === 'isGstOnDueAgent') Object.assign(next, emptyGst('da'));
    // IGST, or SGST and CGST - typing the one empties the other, in both GST blocks
    for (const prefix of ['', 'da']) {
      const keyOf = (head) => (prefix ? prefix + head : head.charAt(0).toLowerCase() + head.slice(1)) + 'Amount';
      if (key === keyOf('Igst') && num(value) > 0) Object.assign(next, { [keyOf('Sgst')]: '', [keyOf('Cgst')]: '' });
      if ([keyOf('Sgst'), keyOf('Cgst')].includes(key) && num(value) > 0) next[keyOf('Igst')] = '';
    }
    return next;
  });
  // the TDS Party picked brings its rate for TDS On Contract
  const setTdsParty = (name) => setHeader((old) => ({ ...old, tdsParty: name, ...(isOn(old.isTdsOnContract) && rateOfTdsParty(name) ? { tdsContractRate: rateOfTdsParty(name) } : {}) }));
  const pickAddress = (text) => {
    const address = addresses.find((entry) => entry.text === text);
    setHeader((old) => ({ ...old, address: text || '', ...(address ? { partyGstin: address.partyGstin, stateName: address.stateName, stateCode: address.stateCode } : {}) }));
  };
  // Due Agent (CC) follows the AWBs picked, as Total Prepaid does; it can be typed over
  const tick = (awbId, isTicked) => {
    const next = { ...ticked, [awbId]: isTicked };
    setTicked(next);
    setHeader((old) => ({ ...old, dueAgentCc: asText(sumOf(awbs.filter((awb) => next[awb.id]), 'dueAgentCc')) }));
  };

  const openPosted = async (postingId, note = '') => {
    const answer = await accountsApi.csrPostingOpen(postingId);
    const saved = answer.header;
    keepsAddress.current = true;
    setStatusKey(String(postingId)); setPosting(answer.posting); setPostedAwbs(answer.awbs);
    setHeader({ ...blankHeader(), ...Object.fromEntries(Object.entries(saved).filter(([key, value]) => key in blankHeader() && value !== null && value !== undefined).map(([key, value]) => [key, typeof value === 'number' ? asText(value) : typeof value === 'boolean' ? (value ? 1 : 0) : value])) });
    if (saved.branchCode) setTop((old) => ({ ...old, branch: branchValue(saved.branchCode, saved.division) }));
    setMessage(note);
  };
  // the AWBs not posted yet, all picked, with the accounts and the posting date the screen offers
  const startNew = (entry, answer) => {
    const waiting = entry.awbs.filter((awb) => !awb.postingId);
    keepsAddress.current = false;
    setStatusKey(UNPOSTED); setPosting(null); setPostedAwbs([]);
    setTicked(Object.fromEntries(waiting.map((awb) => [awb.id, true])));
    const offered = Object.fromEntries(ACCOUNT_KEYS.map((key) => [key, (answer.defaults && answer.defaults[key]) || '']));
    setHeader({ ...blankHeader(), ...offered, partyLedgerId: entry.partyLedgerId || '', postingDate: answer.postingDate, dueAgentCc: asText(sumOf(waiting, 'dueAgentCc')) });
  };
  const pickStatus = async (row) => {
    setMessage(''); setPreview(null);
    try {
      if (row.posting) await openPosted(row.posting.id);
      else startNew(party, data);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  // a party picked shows its CSRs; the AWBs waiting to be posted open by themselves, else its first posted CSR
  const pickParty = async (entry) => {
    setMessage(''); forgetCsr(); setHeader(blankHeader());
    setPartyKey(entry.partyKey);
    try {
      if (entry.unpostedCount) startNew(entry, data);
      else if (entry.postings.length) await openPosted(entry.postings[0].id);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };

  const bodyOf = () => ({ header: { ...header, ...branchParts(top.branch), partyType: top.partyType, period, partyKey, partyName: party ? party.partyName : '', awbIds: picked.map((awb) => awb.id) } });
  const during = async (work) => {
    setMessage(''); setIsBusy(true);
    try { await work(); } catch (error) { setMessage('Not saved: ' + errorMessage(error)); }
    setIsBusy(false);
  };
  const post = () => during(async () => {
    const saved = await accountsApi.csrPostingPost(bodyOf());
    await loadParties(top.partyType, period);
    await openPosted(saved.id);
    const voucher = await accountsApi.csrPostingOpen(saved.id);
    setMessage('Saved - CSR Posting successful (' + voucher.posting.voucherNumber + ')');
  });
  const removeCsr = async () => {
    if (!posting || !(await askConfirm({ title: 'Delete CSR', message: 'Delete the CSR of ' + (party ? party.partyName : 'this party') + ' (voucher ' + posting.voucherNumber + ')? Its AWBs can be posted again.', okLabel: 'Delete', tone: 'danger' }))) return;
    await during(async () => {
      await accountsApi.csrPostingDelete(posting.id);
      forgetParty(); setHeader(blankHeader());
      await loadParties(top.partyType, period);
      setMessage('Deleted - CSR Posting deleted successfully');
    });
  };
  const showPreview = async () => {
    setMessage('');
    try {
      setPreview(await accountsApi.csrPostingPreview(bodyOf()));
    } catch (error) {
      setMessage('Preview: ' + errorMessage(error));
    }
  };
  const print = async () => {
    // iCAFFE's own words when no posted CSR is on the screen
    if (!posting) { setMessage('Please select a airline.'); return; }
    try {
      if (!printVoucher(await accountsApi.voucherDeskVoucher(posting.voucherId))) setMessage(POP_UPS);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const clear = () => { setTop(blankTop()); forgetParty(); setData(null); setHeader(blankHeader()); setMessage(''); };

  return {
    look: { ...look, branches: branchChoices(branches.list) }, tdsParties, top, setTopBox, data, party, partyKey, pickParty, statusRows, statusKey, pickStatus, awbs, ticked, tick, picked, header, setHeaderBox, setTdsParty,
    addresses, pickAddress, totals, posting, isPosted, isAirline, preview, setPreview, message, isBusy, post, removeCsr, showPreview, print, clear,
  };
}
