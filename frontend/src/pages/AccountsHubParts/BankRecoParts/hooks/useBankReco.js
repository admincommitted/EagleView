import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { accountsApi } from '../../accountsApi';
import { fmtDate, lookup, todayIso } from '../../ui';
import { printReport } from '../../ReportsDeskParts/reportOutput';
import { saveCsv } from '../../ReportsDeskParts/csvFile';
import { isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import {
  BANK_GROUPS, CSV_COLUMNS, FAILED_COLUMNS, FIRST_SORT, GRID_COLUMNS, NOT_CSV, NO_BANK, blankFoot, blankSearch, failedCsvRows, gridRowOf, gridTotalsOf, recoStatementOf, sampleCsvRows, sortedRows,
} from '../bankRecoBoxes';
import { printRecoStatement } from '../recoPrints';

const SEARCH_FIRST = 'Search first - the grid is empty';
const plural = (count, word) => count + ' ' + word + (count === 1 ? '' : 's');

/**
 * Bank Reconciliation: the search, the Clear Dates typed in the grid and their Update, the CSV of clear dates and
 * the prints. `note.top` is said beside Search, `note.foot` beside Update.
 */
export function useBankReco() {
  const [look, setLook] = useState({ books: [] });
  const [filters, setFilters] = useState(() => blankSearch(todayIso()));
  const [result, setResult] = useState(null);
  // the boxes as they stood when the rows on the screen were searched: Update and the prints go by them
  const [searched, setSearched] = useState(null);
  // the Clear Dates typed since the search, by line
  const [typed, setTyped] = useState({});
  const [sort, setSort] = useState(FIRST_SORT);
  const [foot, setFoot] = useState(blankFoot);
  const [failed, setFailed] = useState(null);
  const [note, setNote] = useState({ top: '', foot: '' });
  const [isBusy, setIsBusy] = useState(false);
  // Clear draws the boxes afresh, so a bank name half typed goes too
  const [clearCount, setClearCount] = useState(0);

  useEffect(() => {
    const loadBanks = async () => setLook({ books: await lookup('ledgers-in?groups=' + encodeURIComponent(BANK_GROUPS)) });
    loadBanks();
  }, []);

  const say = (place, text) => setNote({ top: '', foot: '', [place]: text });
  const clearDateOf = (line) => (line.id in typed ? typed[line.id] : line.clearDate);
  const rows = result ? sortedRows(result.rows.map((line) => gridRowOf(line, clearDateOf(line))), sort) : [];
  const totals = gridTotalsOf(rows);
  const isEdited = (row) => row.id in typed && typed[row.id] !== (result.rows.find((line) => line.id === row.id) || {}).clearDate;
  const editedCount = result ? result.rows.filter((line) => line.id in typed && typed[line.id] !== line.clearDate).length : 0;

  const setBox = (key, value) => {
    // another bank: the cheques on the screen belong to the one before
    if (key === 'ledgerId' && String(value) !== String(filters.ledgerId)) { setResult(null); setSearched(null); setTyped({}); }
    setFilters((old) => ({ ...old, [key]: value }));
  };
  const setFootBox = (key, value) => setFoot((old) => ({ ...old, [key]: value }));
  const setClearDate = (lineId, value) => setTyped((old) => ({ ...old, [lineId]: value || '' }));
  const sortBy = (key) => setSort((old) => ({ key, descending: old.key === key ? !old.descending : false }));

  const run = async (boxes) => {
    const answer = await accountsApi.bankRecoSearch(Object.fromEntries(Object.entries(boxes).filter(([, value]) => !isBlank(value))));
    setResult(answer); setSearched(boxes); setTyped({});
  };
  const during = async (place, work) => {
    setNote({ top: '', foot: '' }); setIsBusy(true);
    try { await work(); } catch (error) { say(place, errorMessage(error)); }
    setIsBusy(false);
  };

  const search = () => {
    const missing = [!filters.ledgerId && NO_BANK, !filters.from && 'Please Select From Date.', !filters.to && 'Please Select To Date.'].filter(Boolean);
    if (missing.length) { say('top', missing.join(' ')); return; }
    during('top', () => run(filters));
  };

  // Update: a row with a Clear Date is cleared on that date, a row whose date was emptied is not cleared any more.
  // Only the rows whose date was changed are sent - the others would be written as they already are.
  const update = () => {
    if (!result) { say('foot', SEARCH_FIRST); return; }
    const edited = rows.filter(isEdited);
    if (!edited.length) { say('foot', 'Nothing to update - no Clear Date was changed'); return; }
    during('foot', async () => {
      const answer = await accountsApi.bankRecoUpdate({ ledgerId: searched.ledgerId, rows: edited.map((row) => ({ id: row.id, clearDate: row.clearDate })) });
      await run(searched);
      say('foot', 'Updated - ' + [answer.cleared && 'Clear Date saved on ' + plural(answer.cleared, 'cheque'), answer.uncleared && plural(answer.uncleared, 'cheque') + ' marked not cleared'].filter(Boolean).join(', '));
    });
  };

  const upload = (file) => {
    if (!filters.ledgerId) { say('top', NO_BANK); return; }
    if (!file || !/\.csv$/i.test(file.name)) { say('top', NOT_CSV); return; }
    during('top', async () => {
      const answer = await accountsApi.bankRecoUpload(filters.ledgerId, file);
      setFailed(answer.failed);
      if (searched) await run(searched);
      const failedPart = answer.failed.length ? plural(answer.failed.length, 'row') + ' found no cheque - see Download Failed Cheque' : '';
      if (!answer.updated) say('top', 'No Clear Date was written' + (failedPart ? ' - ' + failedPart : ' - the file has no row with a CLEARDATE'));
      else say('top', 'Updated - Clear Date written on ' + plural(answer.updated, 'cheque') + (failedPart ? '; ' + failedPart : ''));
    });
  };
  const sampleCsv = () => {
    if (!rows.length) { say('top', 'Search first - the sample is made from the cheques in the grid'); return; }
    saveCsv('BankReco', CSV_COLUMNS, sampleCsvRows(result.bank, rows));
  };
  const downloadFailed = () => {
    if (!failed) { say('top', 'Upload a file first - this gives the rows of it that found no cheque'); return; }
    if (!failed.length) { say('top', 'No failed cheque - every row of the last upload found its cheque'); return; }
    saveCsv('BankRecoFailed', FAILED_COLUMNS, failedCsvRows(failed));
  };

  const printList = () => {
    if (!result) { say('top', SEARCH_FIRST); return; }
    const amountPart = isBlank(searched.amount) ? '' : ', ' + searched.side + ' ' + searched.condition + ' ' + searched.amount;
    printReport({
      title: 'Bank Reconciliation List', subtitle: 'Bank Reconciliation - ' + result.bank.name, period: 'From ' + fmtDate(result.from) + ' To ' + fmtDate(result.to), scope: searched.status + amountPart,
      cols: GRID_COLUMNS, rows, totals, totalKeys: ['dr', 'cr'],
      note: result.count > result.rows.length ? 'The first ' + result.rows.length + ' of ' + result.count + ' cheques are printed.' : '',
    });
  };
  // Print: the statement with the cheques behind it; Print Summary: the statement alone
  const print = (withCheques) => {
    if (!result) { say('foot', SEARCH_FIRST); return; }
    if (editedCount) { say('foot', 'Update first - ' + plural(editedCount, 'Clear Date') + ' typed in the grid ' + (editedCount === 1 ? 'is' : 'are') + ' not saved yet'); return; }
    setNote({ top: '', foot: '' });
    printRecoStatement({ bank: result.bank, from: result.from, to: result.to, currency: foot.currency, statement: recoStatementOf(result.statement, foot), openLines: result.openLines, withCheques });
  };

  const clear = () => {
    setFilters(blankSearch(todayIso())); setResult(null); setSearched(null); setTyped({}); setSort(FIRST_SORT); setFoot(blankFoot()); setFailed(null); setNote({ top: '', foot: '' });
    setClearCount((count) => count + 1);
  };

  return {
    look, filters, setBox, foot, setFootBox, result, rows, totals, sort, sortBy, isEdited, editedCount, setClearDate, note, isBusy, clearCount,
    search, update, upload, sampleCsv, downloadFailed, printList, print, clear,
  };
}
