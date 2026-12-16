import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { lookup, todayIso } from '../../ui';
import { printVoucher } from '../../printVoucher';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices, branchParts } from '../../VoucherEntryParts/voucherEntryBoxes';
import { KINDS, blankRaise, gridRowOf, journalAccounts, raiseFormOf, raiseProblem, weekAgo } from '../branchTransferBoxes';

const POP_UPS = 'Allow pop-ups for this site to print';

/**
 * Inter Branch Transfer - Raise (bank or cash): the boxes, Save / Modify / Delete / Clear / Print, and the Search
 * with its grid (Edit, Copy, AuditTrail).
 */
export function useBranchRaise(kind) {
  const branches = useMyBranches();
  const [look, setLook] = useState({ books: [], targets: [], ledger: [] });
  const [form, setForm] = useState(() => blankRaise(todayIso()));
  // the transfer in the boxes for Modify / Delete; with none, the boxes are a new transfer
  const [opened, setOpened] = useState(null);
  const [search, setSearch] = useState(() => ({ from: weekAgo(), to: todayIso() }));
  const [rows, setRows] = useState(null);
  const [auditOf, setAuditOf] = useState(null);
  const [message, setMessage] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  // Clear draws the boxes afresh, so a name half typed goes too
  const [clearCount, setClearCount] = useState(0);

  useEffect(() => {
    const loadLists = async () => {
      // a journal transfer picks its accounts from the whole list, a bank or cash transfer from its own books
      const [books, targets] = await Promise.all([KINDS[kind].hasLines ? lookup('ledgers') : lookup('ledgers-in?groups=' + encodeURIComponent(KINDS[kind].groups)), accountsApi.otherDeskIbBranches()]);
      setLook({ books, ledger: journalAccounts(books), targets: targets.map((branch) => ({ id: branch.code, name: [branch.code, branch.name].filter(Boolean).join(' - ') })) });
    };
    loadLists();
  }, [kind]);

  const setBox = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const setSearchBox = (key, value) => setSearch((old) => ({ ...old, [key]: value }));
  const bodyOf = () => ({ kind, ...form, ...branchParts(form.branch) });
  const emptyBoxes = () => { setForm(blankRaise(todayIso())); setOpened(null); setClearCount((count) => count + 1); };
  const clear = () => { emptyBoxes(); setMessage(''); };

  const runSearch = async () => setRows((await accountsApi.branchRaised({ kind, ...search })).map((view) => gridRowOf(view, 'raise')));
  const during = async (work) => {
    setMessage(''); setIsBusy(true);
    try { await work(); } catch (error) { setMessage(errorMessage(error)); }
    setIsBusy(false);
  };
  const query = () => during(runSearch);

  // Save and Modify end as on iCAFFE: the voucher no is said, the boxes are cleared and the Search is run again
  const send = (call, word) => {
    const problem = raiseProblem(form, kind);
    if (problem) { setMessage(problem); return; }
    during(async () => {
      const saved = await call(bodyOf());
      emptyBoxes();
      await runSearch();
      setMessage(word + ' - Transfer Voucher No. : ' + (saved.voucherNumber || (opened ? opened.raise.voucherNumber : '')));
    });
  };
  const save = () => send(accountsApi.branchRaise, 'Saved');
  const modify = () => {
    if (!opened) { setMessage('Cannot modify. No Record selected.'); return; }
    send((body) => accountsApi.branchModifyRaise(opened.id, body), 'Updated');
  };
  const remove = async () => {
    if (!opened) { setMessage('Cannot delete. No Record selected.'); return; }
    if (!(await askConfirm({ title: 'Delete', message: 'Do you really want to delete this record ?', okLabel: 'Delete', tone: 'danger' }))) return;
    await during(async () => {
      await accountsApi.branchDeleteRaise(opened.id, kind);
      emptyBoxes();
      await runSearch();
      setMessage('Deleted - Record deleted successfully.');
    });
  };

  // Edit puts a transfer of the grid into the boxes; Copy puts its values there as a new transfer
  const edit = (row) => { setForm(raiseFormOf(row.view.raise)); setOpened(row.view); setMessage(''); setClearCount((count) => count + 1); };
  const copy = (row) => { setForm({ ...raiseFormOf(row.view.raise), date: todayIso() }); setOpened(null); setMessage(''); setClearCount((count) => count + 1); };
  const print = () => {
    if (!opened) { setMessage('Search, and open a voucher with Edit, to print it'); return; }
    during(async () => { if (!printVoucher(await accountsApi.voucherDeskVoucher(opened.raise.voucherId))) setMessage(POP_UPS); });
  };

  return {
    kind, look: { ...look, branches: branchChoices(branches.list) }, form, setBox, setMessage, opened, search, setSearchBox, rows, query, save, modify, remove, clear, edit, copy, print,
    auditOf, setAuditOf, message, isBusy, clearCount,
  };
}
