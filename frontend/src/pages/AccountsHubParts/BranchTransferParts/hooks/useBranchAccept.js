import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { lookup, todayIso } from '../../ui';
import { printVoucher } from '../../printVoucher';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices, branchParts } from '../../VoucherEntryParts/voucherEntryBoxes';
import { KINDS, acceptFormOf, acceptFormOfPending, acceptProblem, blankAccept, gridRowOf, journalAccounts, weekAgo } from '../branchTransferBoxes';

const POP_UPS = 'Allow pop-ups for this site to print';
const ACCEPTED = 'Accepted';

/**
 * Inter Branch Transfer - Accept (bank or cash): the pending grid a transfer is picked from, the boxes the receiving
 * branch fills, Save / Modify / Delete / Clear / Print, and the Search tab of the accepted vouchers.
 */
export function useBranchAccept(kind) {
  const branches = useMyBranches();
  const [look, setLook] = useState({ books: [], ledger: [] });
  const [form, setForm] = useState(() => blankAccept(todayIso()));
  // the transfer in the boxes: picked from the pending grid (Save), or an accepted one opened with Edit (Modify / Delete)
  const [picked, setPicked] = useState(null);
  const [pending, setPending] = useState([]);
  const [tab, setTab] = useState('form');
  const [search, setSearch] = useState(() => ({ from: weekAgo(), to: todayIso() }));
  const [rows, setRows] = useState(null);
  const [auditOf, setAuditOf] = useState(null);
  const [message, setMessage] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [clearCount, setClearCount] = useState(0);

  const loadPending = async () => setPending((await accountsApi.branchPending({ kind })).map((view) => gridRowOf(view, 'raise')));
  const runSearch = async () => setRows((await accountsApi.branchAccepted({ kind, ...search })).map((view) => gridRowOf(view, 'accept')));
  useEffect(() => {
    const loadLists = async () => {
      const books = await (KINDS[kind].hasLines ? lookup('ledgers') : lookup('ledgers-in?groups=' + encodeURIComponent(KINDS[kind].groups)));
      setLook({ books, ledger: journalAccounts(books) });
      try { await loadPending(); await runSearch(); } catch (error) { setMessage(errorMessage(error)); }
    };
    loadLists();
  }, [kind]);

  const isAccepted = Boolean(picked && picked.status === ACCEPTED);
  // a transfer is accepted under the branch it was raised to
  const allChoices = branchChoices(branches.list);
  const choices = picked ? allChoices.filter((choice) => choice.id.startsWith(picked.raise.toBranch + '|')) : allChoices;

  const setBox = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const setSearchBox = (key, value) => setSearch((old) => ({ ...old, [key]: value }));
  const bodyOf = () => ({ kind, ...form, ...branchParts(form.branch) });
  const emptyBoxes = () => { setForm(blankAccept(todayIso())); setPicked(null); setClearCount((count) => count + 1); };
  const clear = () => { emptyBoxes(); setMessage(''); };
  const during = async (work) => {
    setMessage(''); setIsBusy(true);
    try { await work(); } catch (error) { setMessage(errorMessage(error)); }
    setIsBusy(false);
  };
  const query = () => during(runSearch);
  const refresh = async () => { emptyBoxes(); await loadPending(); await runSearch(); };

  // Select of the pending grid: what the other branch raised comes into the locked boxes
  const select = (row) => { setForm(acceptFormOfPending(row.view, todayIso())); setPicked(row.view); setMessage(''); setClearCount((count) => count + 1); };
  // Edit of the Search grid: an accepted transfer back in the boxes
  const edit = (row) => { setForm(acceptFormOf(row.view)); setPicked(row.view); setTab('form'); setMessage(''); setClearCount((count) => count + 1); };

  const send = (call, word) => {
    const problem = acceptProblem(form, picked);
    if (problem) { setMessage(problem); return; }
    during(async () => {
      const saved = await call(picked.id, bodyOf());
      const number = saved.voucherNumber || (picked.accept ? picked.accept.voucherNumber : '');
      await refresh();
      setMessage(word + ' - Transfer Voucher No. : ' + number);
    });
  };
  const save = () => {
    if (isAccepted) { setMessage('Cannot add. Form is already loaded with another record.'); return; }
    send(accountsApi.branchAccept, 'Saved');
  };
  const modify = () => {
    if (!isAccepted) { setMessage('Cannot modify. No Record selected.'); return; }
    send(accountsApi.branchModifyAccept, 'Updated');
  };
  const remove = async () => {
    if (!isAccepted) { setMessage('Cannot delete. No Record selected.'); return; }
    if (!(await askConfirm({ title: 'Delete', message: 'Do you really want to delete this record ?', note: 'The transfer goes back to the pending list, to be accepted again.', okLabel: 'Delete', tone: 'danger' }))) return;
    await during(async () => {
      await accountsApi.branchDeleteAccept(picked.id, kind);
      await refresh();
      setMessage('Deleted - Record deleted successfully.');
    });
  };
  const print = () => {
    if (!isAccepted) { setMessage('Search, and open a voucher with Edit, to print it'); return; }
    during(async () => { if (!printVoucher(await accountsApi.voucherDeskVoucher(picked.accept.voucherId))) setMessage(POP_UPS); });
  };

  return {
    kind, look: { ...look, branches: choices }, form, setBox, setMessage, picked, isAccepted, pending, tab, setTab, search, setSearchBox, rows, query, select, edit, save, modify, remove, clear, print,
    auditOf, setAuditOf, message, isBusy, clearCount,
  };
}
