import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { lookup, todayIso } from '../../ui';
import { isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { BANK_GROUPS, blankBook, blankSearch, cancelProblem, clearedSearch, newBookProblem, searchOfNewBook, sortedRows, uncancelProblem } from '../chequeBookBoxes';

const plural = (count, word) => count + ' ' + word + (count === 1 ? '' : 's');
const NO_NOTE = { add: '', search: '', cancel: '' };

/**
 * Cheque Book Management: Add New Cheque(s), the Search with its Query, and Cancel / Un-Cancel of the leaf picked
 * in the grid. `note.add` is said beside Add New Cheque(s), `note.search` beside Query, `note.cancel` beside Cancel
 * Cheque.
 */
export function useChequeBook() {
  const branches = useMyBranches();
  const [look, setLook] = useState({ books: [], ledger: [], branches: [] });
  const [book, setBook] = useState(() => blankBook(todayIso(), branches.mine));
  const [filters, setFilters] = useState(() => blankSearch(todayIso()));
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [result, setResult] = useState(null);
  // the boxes as they stood when the rows on the screen were searched: a cancel reads the list again by them
  const [searched, setSearched] = useState(null);
  const [pickedKey, setPickedKey] = useState('');
  const [remarks, setRemarks] = useState('');
  const [sort, setSort] = useState(null);
  const [note, setNote] = useState(NO_NOTE);
  const [isBusy, setIsBusy] = useState(false);
  // Clear draws the boxes afresh, so a name half typed goes too
  const [clearCount, setClearCount] = useState({ add: 0, search: 0 });

  useEffect(() => {
    const loadLists = async () => {
      const [books, ledger] = await Promise.all([lookup('ledgers-in?groups=' + encodeURIComponent(BANK_GROUPS)), lookup('ledgers')]);
      setLook((old) => ({ ...old, books, ledger }));
    };
    loadLists();
  }, []);
  const branchList = branches.list.map((branch) => ({ id: branch.code, name: [branch.code, branch.name].filter(Boolean).join(' - ') }));

  const say = (place, text) => setNote({ ...NO_NOTE, [place]: text });
  const rows = result ? sortedRows(result.rows, sort) : [];
  const picked = rows.find((row) => row.key === pickedKey) || null;

  const setBookBox = (key, value) => setBook((old) => ({ ...old, [key]: value }));
  const setBox = (key, value) => setFilters((old) => ({ ...old, [key]: value }));
  const sortBy = (key) => setSort((old) => ({ key, descending: old && old.key === key ? !old.descending : false }));
  const pick = (row) => setPickedKey((old) => (old === row.key ? '' : row.key));

  const run = async (boxes) => {
    const answer = await accountsApi.chequeQuery(Object.fromEntries(Object.entries(boxes).filter(([, value]) => !isBlank(value))));
    setResult(answer); setSearched(boxes); setPickedKey('');
  };
  const during = async (place, work) => {
    setNote(NO_NOTE); setIsBusy(true);
    try { await work(); } catch (error) { say(place, errorMessage(error)); }
    setIsBusy(false);
  };

  // ---- Add New Cheque(s)
  const addBook = () => {
    const problem = newBookProblem(book);
    if (problem) { say('add', problem); return; }
    during('add', async () => {
      const added = await accountsApi.chequeAddBook(book);
      // the Search is set to show the leaves just added, and run
      const boxes = searchOfNewBook(book);
      setFilters(boxes); setSort(null);
      await run(boxes);
      say('add', 'Saved - ' + plural(added.added, 'cheque') + ' added (' + added.fromNo + (added.added > 1 ? ' to ' + added.toNo : '') + ')');
    });
  };
  const clearBook = () => { setBook(blankBook('', '')); setNote(NO_NOTE); setClearCount((old) => ({ ...old, add: old.add + 1 })); };

  // ---- Search
  const query = () => during('search', () => run(filters));
  const clearQuery = () => { setFilters(clearedSearch); setRemarks(''); setNote(NO_NOTE); setClearCount((old) => ({ ...old, search: old.search + 1 })); };

  // ---- Cancel Cheque / Un-Cancel Cheque
  const change = async (problem, question, send, done) => {
    if (problem) { say('cancel', problem); return; }
    if (!(await askConfirm({ title: question.title, message: question.message, okLabel: question.okLabel, tone: question.tone }))) return;
    await during('cancel', async () => {
      const answer = await send({ bookId: picked.bookId, chequeNo: picked.chequeNo, remarks });
      await run(searched);
      setRemarks('');
      say('cancel', 'Updated - cheque ' + answer.chequeNo + ' ' + done);
    });
  };
  const cancelCheque = () => change(
    cancelProblem(picked, remarks),
    { title: 'Cancel Cheque', message: 'Are you sure you want to cancel cheque ' + (picked ? picked.chequeNo : '') + '?', okLabel: 'Cancel Cheque', tone: 'danger' },
    accountsApi.chequeCancel, 'cancelled',
  );
  const uncancelCheque = () => change(
    uncancelProblem(picked),
    { title: 'Un-Cancel Cheque', message: 'Are you sure you want to un-cancel cheque ' + (picked ? picked.chequeNo : '') + '?', okLabel: 'Un-Cancel Cheque' },
    accountsApi.chequeUncancel, 'un-cancelled',
  );

  return {
    look: { ...look, branches: branchList }, book, setBookBox, addBook, clearBook, filters, setBox, isSearchOpen, setIsSearchOpen, query, clearQuery, result, rows, picked, pick, sort, sortBy,
    remarks, setRemarks, cancelCheque, uncancelCheque, note, isBusy, clearCount,
  };
}
