import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { fyId, lookup, todayIso } from '../../ui';
import { printVoucher } from '../../printVoucher';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices } from '../../VoucherEntryParts/voucherEntryBoxes';
import { GRID_COLUMNS, blankSearch, decisionNote, queryOf, searchProblem, usesDocket } from '../approvalSystemBoxes';
import { gridHtml, printGridPage } from '../approvalPrint';

const NO_NOTES = { search: '', act: '' };
const NO_TICKS = { approve: {}, reject: {}, print: {} };
// the year of the top bar: its first day opens the period searched
const yearStart = () => (window.__acctx || {}).fyStart || '';
const MAY = { approve: 'canApprove', reject: 'canReject' };

/** Approval System (Vouchers): the search, the ticks of the list, and Approve / Reject / Print of the vouchers ticked. */
export function useApprovalSystem() {
  const branches = useMyBranches();
  const [yearName, setYearName] = useState('');
  const [filters, setFilters] = useState(() => blankSearch(yearStart(), todayIso()));
  const [result, setResult] = useState(null);
  // the boxes as they stood when the list on the screen was searched: it is read again by them after a decision
  const [searched, setSearched] = useState(null);
  const [ticks, setTicks] = useState(NO_TICKS);
  const [remarks, setRemarks] = useState('');
  // the voucher whose Reject was pressed, with the remark being typed for it
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState(NO_NOTES);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const loadYear = async () => {
      const year = (await lookup('years')).find((entry) => String(entry.id) === String(fyId()));
      setYearName(year ? year.code || year.name : '');
    };
    loadYear();
  }, []);

  const units = filters.scope === 'Branch'
    ? branches.list.map((branch) => ({ id: branch.code, name: [branch.code, branch.name].filter(Boolean).join(' - ') }))
    : filters.scope === 'Division' ? branchChoices(branches.list) : [];
  const rows = result ? result.rows : [];
  const tickedOf = (kind) => rows.filter((row) => ticks[kind][row.id]);
  const isAllTicked = (kind) => { const open = rows.filter((row) => !MAY[kind] || row[MAY[kind]]); return open.length > 0 && open.every((row) => ticks[kind][row.id]); };

  const say = (place, text) => setNote({ ...NO_NOTES, [place]: text });
  const setBox = (key, value) => setFilters((old) => ({
    ...old, [key]: value,
    ...(key === 'scope' ? { unit: '' } : {}),
    // another Voucher Type has its own sub types; a sub type that asks for no docket keeps none
    ...(key === 'voucherType' ? { subType: '', voucherNo: '', docketNo: '' } : {}),
    ...(key === 'subType' && !usesDocket(value) ? { docketNo: '' } : {}),
    ...(key === 'subType' && !value ? { voucherNo: '' } : {}),
  }));
  // a voucher is ticked for Approve or for Reject, not both
  const tick = (kind, id, isOn) => setTicks((old) => ({ ...old, [kind]: { ...old[kind], [id]: isOn }, ...(isOn && kind === 'approve' ? { reject: { ...old.reject, [id]: false } } : {}), ...(isOn && kind === 'reject' ? { approve: { ...old.approve, [id]: false } } : {}) }));
  const tickAll = (kind, isOn) => setTicks((old) => {
    const mine = Object.fromEntries(rows.filter((row) => !MAY[kind] || row[MAY[kind]]).map((row) => [row.id, isOn]));
    const other = kind === 'approve' ? 'reject' : kind === 'reject' ? 'approve' : null;
    return { ...old, [kind]: mine, ...(isOn && other ? { [other]: {} } : {}) };
  });

  const run = async (boxes) => {
    const answer = await accountsApi.approvalVouchers(queryOf(boxes));
    setResult(answer); setSearched(boxes); setTicks(NO_TICKS); setRejecting(null);
    return answer;
  };
  const during = async (place, work) => {
    setNote(NO_NOTES); setIsBusy(true);
    try { await work(); } catch (error) { say(place, errorMessage(error)); }
    setIsBusy(false);
  };
  const search = () => {
    const problem = searchProblem(filters);
    if (problem) { say('search', problem); return; }
    during('search', async () => { const answer = await run(filters); if (!answer.rows.length) say('search', 'No Record Found.'); });
  };

  // each voucher goes through its own status call, which keeps the approval limit, the closed month and the audit
  // trail; one that is refused does not stop the others
  const decide = (vouchers, status, reason) => during('act', async () => {
    const failed = [];
    for (const voucher of vouchers) {
      try {
        await accountsApi.voucherDeskSetStatus(voucher.id, { status, rejectionReason: status === 'Rejected' ? reason : undefined });
      } catch (error) {
        failed.push({ voucherNo: voucher.voucherNo, error: errorMessage(error) });
      }
    }
    await run(searched);
    say('act', decisionNote(status === 'Approved' ? 'approved' : 'rejected', vouchers.length - failed.length, failed));
  });

  const approveOne = (row) => (row.canApprove ? decide([row], 'Approved') : say('act', 'Only a pending voucher can be approved.'));
  const approveTicked = () => {
    const chosen = tickedOf('approve');
    if (!chosen.length) { say('act', 'Cannot Approve. No Record selected.'); return; }
    decide(chosen, 'Approved');
  };
  const rejectOne = (row) => { if (!row.canReject) { say('act', 'Pending Voucher can only Reject.'); return; } setNote(NO_NOTES); setRejecting({ row, text: '' }); };
  const setRejectText = (text) => setRejecting((old) => (old ? { ...old, text } : old));
  const confirmReject = () => {
    if (!rejecting.text.trim()) { say('act', 'Please Enter Remarks.'); return; }
    decide([rejecting.row], 'Rejected', rejecting.text.trim());
  };
  const rejectTicked = async () => {
    const chosen = tickedOf('reject');
    if (!chosen.length) { say('act', 'Cannot Reject. No Record selected.'); return; }
    if (!remarks.trim()) { say('act', 'Please Enter Remarks.'); return; }
    const isSure = await askConfirm({ title: 'Reject the vouchers ticked', message: 'Reject ' + chosen.length + (chosen.length === 1 ? ' voucher' : ' vouchers') + '? A rejected voucher is taken out of the books.', okLabel: 'Reject all ticked', tone: 'danger' });
    if (!isSure) return;
    await decide(chosen, 'Rejected', remarks.trim());
    setRemarks('');
  };

  const printTicked = () => {
    const chosen = tickedOf('print');
    if (!chosen.length) { say('act', 'Cannot print. No Record selected.'); return; }
    during('act', async () => {
      for (const row of chosen) {
        if (!printVoucher(await accountsApi.voucherDeskVoucher(row.id))) { say('act', 'Allow pop-ups for this site to print'); return; }
      }
    });
  };
  const printGrid = () => {
    if (!result) { say('act', 'Please search grid details.'); return; }
    const period = searched.voucherNo || searched.docketNo ? '' : [searched.from, searched.to].filter(Boolean).join(' to ');
    printGridPage(gridHtml(searched.subType + (period ? ', ' + period : ''), [{ key: 'verifiedBy', label: 'Verified By' }, ...GRID_COLUMNS], rows));
  };
  const clear = () => { setFilters(blankSearch(yearStart(), todayIso())); setResult(null); setSearched(null); setTicks(NO_TICKS); setRemarks(''); setRejecting(null); setNote(NO_NOTES); };

  return {
    filters, setBox, units, yearName, result, rows, searched, ticks, tick, tickAll, isAllTicked, remarks, setRemarks, rejecting, setRejectText, confirmReject, cancelReject: () => setRejecting(null),
    search, approveOne, approveTicked, rejectOne, rejectTicked, printTicked, printGrid, clear, note, isBusy,
  };
}
