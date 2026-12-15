import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { fyId, lookup, todayIso } from '../../ui';
import { isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices } from '../../VoucherEntryParts/voucherEntryBoxes';
import { amountsOf, blankChallan, blankQuery, blankSearch, challanBodyOf, deductionQueryOf, editOf, queryProblem, quarterRange, saveProblem, searchProblem } from '../tdsUpdationBoxes';
import { printSubmitted } from '../tdsPrint';

const BANK_GROUPS = 'Bank Accounts,Bank OD A/c,Cash-in-Hand';
const NO_NOTES = { query: '', search: '', save: '' };
const editsOf = (rows) => Object.fromEntries(rows.map((row) => [row.key, editOf(row)]));

/** TDS Payable Updation: the payment voucher picked, its challan boxes, and the deductions ticked against it. */
export function useTdsUpdation() {
  const branches = useMyBranches();
  const [look, setLook] = useState({ books: [], ledgers: [], accounts: [], years: [] });
  const [query, setQuery] = useState(() => blankQuery(todayIso()));
  const [vouchers, setVouchers] = useState(null);
  const [picked, setPicked] = useState(null);
  // what the voucher picked has adjusted so far, as saved
  const [saved, setSaved] = useState(null);
  const [challan, setChallan] = useState(blankChallan);
  const [filters, setFilters] = useState(blankSearch);
  // the Search boxes as they stood when the list on the screen was searched (none: the lines the challan holds)
  const [searched, setSearched] = useState(null);
  const [rows, setRows] = useState([]);
  const [edits, setEdits] = useState({});
  const [print, setPrint] = useState({ yearId: fyId() || '', quarter: '1' });
  const [note, setNote] = useState(NO_NOTES);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const load = async () => {
      const [books, ledgers, accounts, years] = await Promise.all([lookup('ledgers-in?groups=' + encodeURIComponent(BANK_GROUPS)), lookup('ledgers'), accountsApi.tdsAccounts(), lookup('years')]);
      setLook({ books, ledgers, accounts, years });
    };
    load();
  }, []);

  const units = filters.scope === 'Branch'
    ? branches.list.map((branch) => ({ id: branch.code, name: [branch.code, branch.name].filter(Boolean).join(' - ') }))
    : filters.scope === 'Division' ? branchChoices(branches.list) : [];
  const amounts = amountsOf(saved, rows, edits);
  const isAllTicked = rows.length > 0 && rows.every((row) => edits[row.key] && edits[row.key].ticked);

  const say = (place, text) => setNote({ ...NO_NOTES, [place]: text });
  const during = async (place, work) => {
    setNote(NO_NOTES); setIsBusy(true);
    try { await work(); } catch (error) { say(place, errorMessage(error)); }
    setIsBusy(false);
  };
  const showRows = (list) => { setRows(list); setEdits(editsOf(list)); };

  const setQueryBox = (key, value) => setQuery((old) => ({ ...old, [key]: value }));
  const setChallanBox = (key, value) => setChallan((old) => ({ ...old, [key]: value }));
  const setFilter = (key, value) => setFilters((old) => ({ ...old, [key]: value, ...(key === 'scope' ? { unit: '' } : {}) }));
  const toggleAccount = (id, isOn) => setFilters((old) => ({ ...old, tdsLedgerIds: isOn ? [...new Set([...old.tdsLedgerIds, id])] : old.tdsLedgerIds.filter((own) => own !== id) }));
  const allAccounts = (isOn) => setFilters((old) => ({ ...old, tdsLedgerIds: isOn ? look.accounts.map((account) => account.id) : [] }));
  const setPrintBox = (key, value) => setPrint((old) => ({ ...old, [key]: value }));

  // ---- Query and the voucher picked
  const loadVouchers = async (boxes) => setVouchers(await accountsApi.tdsVouchers(Object.fromEntries(Object.entries(boxes).filter(([, value]) => !isBlank(value)))));
  const runQuery = () => {
    const problem = queryProblem(query);
    if (problem) { say('query', problem); return; }
    during('query', () => loadVouchers(query));
  };
  const pick = (voucher) => during('query', async () => {
    const answer = await accountsApi.tdsChallan(voucher.voucherId);
    setPicked(answer.voucher);
    setSaved({ tdsAmount: answer.tdsAmount, adjusted: answer.adjusted });
    setChallan({ ...blankChallan(), ...answer.challan, interest: answer.challan.interest || '', penalty: answer.challan.penalty || '' });
    // the TDS accounts of the lines the challan holds are picked for the next Search, as on iCAFFE
    setFilters((old) => ({ ...old, tdsLedgerIds: answer.tdsLedgerIds.length ? answer.tdsLedgerIds : old.tdsLedgerIds }));
    setSearched(null);
    showRows(answer.rows);
  });

  // ---- the deductions
  const loadRows = async (boxes, voucher) => {
    if (boxes) { showRows((await accountsApi.tdsDeductions(deductionQueryOf(boxes, voucher ? voucher.voucherId : null))).rows); return; }
    showRows(voucher ? (await accountsApi.tdsChallan(voucher.voucherId)).rows : []);
  };
  const search = () => {
    const problem = searchProblem(filters);
    if (problem) { say('search', problem); return; }
    during('search', async () => { await loadRows(filters, picked); setSearched(filters); });
  };
  const rowOf = (key) => rows.find((row) => row.key === key);
  // a line ticked takes its whole Balance Amt and the challan's date, unless something is typed already
  const tickedEdit = (row, old) => ({ ticked: true, adjusted: old.adjusted || String(row.balance), effectiveDate: old.effectiveDate || challan.challanDate || '' });
  const tick = (key, isOn) => setEdits((old) => ({ ...old, [key]: isOn ? tickedEdit(rowOf(key), old[key] || {}) : { ...editOf(rowOf(key)), ticked: false } }));
  const tickAll = (isOn) => setEdits((old) => Object.fromEntries(rows.map((row) => [row.key, isOn ? tickedEdit(row, old[row.key] || {}) : { ...editOf(row), ticked: false }])));
  const setLine = (key, field, value) => setEdits((old) => ({ ...old, [key]: { ...old[key], [field]: value } }));

  // ---- Save, Delete of a line, Clear, Print
  const clearEntry = () => { setPicked(null); setSaved(null); setChallan(blankChallan()); setSearched(null); showRows([]); };
  const save = () => {
    const problem = saveProblem({ picked, challan, rows, edits, amounts });
    if (problem) { say('save', problem); return; }
    during('save', async () => {
      const answer = await accountsApi.tdsSave(challanBodyOf(picked, challan, rows, edits));
      // as on iCAFFE the entry is emptied after a Save; the list of vouchers stays
      clearEntry();
      say('save', 'Saved - TDS Payable Updation successful. ' + picked.voucherNo + ': ' + answer.saved + (answer.saved === 1 ? ' record' : ' records') + ', Balance Amt. ' + answer.balance.toFixed(2));
    });
  };
  const removeLine = async (row) => {
    const isSure = await askConfirm({ title: 'Delete from the challan', message: 'Voucher ' + row.voucherNumber + ' will be immediately deleted from this challan if you choose "Delete". Please choose "Cancel" if you are not sure.', okLabel: 'Delete', tone: 'danger' });
    if (!isSure) return;
    await during('save', async () => {
      await accountsApi.tdsDeleteLine(picked.voucherId, row.voucherId, row.tdsLedgerId);
      const answer = await accountsApi.tdsChallan(picked.voucherId);
      setSaved({ tdsAmount: answer.tdsAmount, adjusted: answer.adjusted });
      await loadRows(searched, picked);
      say('save', 'Deleted - Challan Voucher deleted successfully.');
    });
  };
  const clear = () => { setQuery(blankQuery(todayIso())); setVouchers(null); setFilters(blankSearch()); clearEntry(); setNote(NO_NOTES); };
  const printPaper = () => {
    const year = look.years.find((entry) => String(entry.id) === String(print.yearId));
    if (!year) { say('save', 'Please select Year.'); return; }
    during('save', async () => printSubmitted(await accountsApi.tdsSubmitted(quarterRange(year, print.quarter)), { yearName: year.code || year.name, quarter: print.quarter }));
  };

  return {
    look, units, query, setQueryBox, runQuery, vouchers, pick, picked, challan, setChallanBox, amounts, filters, setFilter, toggleAccount, allAccounts, search,
    rows, edits, tick, tickAll, isAllTicked, setLine, removeLine, save, clear, print, setPrintBox, printPaper, note, isBusy,
  };
}
