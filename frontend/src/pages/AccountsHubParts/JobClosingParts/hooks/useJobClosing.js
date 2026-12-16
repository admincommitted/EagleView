import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { accountsApi } from '../../accountsApi';
import { lookup, todayIso } from '../../ui';
import { isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import { useMyBranches } from '../../VoucherDeskParts/hooks/useMyBranches';
import { branchChoices } from '../../VoucherEntryParts/voucherEntryBoxes';
import { PARTY_GROUPS, blankSearch, changeProblem, queryOf, searchProblem } from '../jobClosingBoxes';

const plural = (count, word) => count + ' ' + word + (count === 1 ? '' : 's');

/** Job Closing: the search, the jobs ticked in the Job List, and Closed / Open with their remark. */
export function useJobClosing() {
  const branches = useMyBranches();
  const [parties, setParties] = useState({ Shipper: [], 'Sub Agent': [] });
  const [filters, setFilters] = useState(() => blankSearch(todayIso()));
  const [result, setResult] = useState(null);
  // the boxes as they stood when the list on the screen was searched: a Closed / Open reads it again by them
  const [searched, setSearched] = useState(null);
  const [ticked, setTicked] = useState({});
  const [remarks, setRemarks] = useState('');
  const [note, setNote] = useState({ search: '', change: '' });
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const loadParties = async () => {
      const [shippers, agents] = await Promise.all(Object.values(PARTY_GROUPS).map((group) => lookup('ledgers-in?groups=' + encodeURIComponent(group))));
      setParties({ Shipper: shippers, 'Sub Agent': agents });
    };
    loadParties();
  }, []);

  // what the box beside Scope offers: nothing for Company, the branches, or the branches with their divisions
  const units = filters.scope === 'Branch'
    ? branches.list.map((branch) => ({ id: branch.code, name: [branch.code, branch.name].filter(Boolean).join(' - ') }))
    : filters.scope === 'Division' ? branchChoices(branches.list) : [];
  const partyList = parties[filters.partyType] || [];
  const rows = result ? result.rows : [];
  const isAllTicked = rows.length > 0 && rows.every((row) => ticked[row.jobNo]);

  const say = (place, text) => setNote({ search: '', change: '', [place]: text });
  const setBox = (key, value) => setFilters((old) => ({
    ...old, [key]: value,
    // another Scope or Party Type: what was picked beside it belonged to the one before
    ...(key === 'scope' ? { unit: '' } : {}), ...(key === 'partyType' ? { partyLedgerId: '' } : {}),
  }));
  const tick = (jobNo, isOn) => setTicked((old) => ({ ...old, [jobNo]: isOn }));
  const tickAll = (isOn) => setTicked(isOn ? Object.fromEntries(rows.map((row) => [row.jobNo, true])) : {});

  const run = async (boxes) => {
    const query = Object.fromEntries(Object.entries(queryOf(boxes)).filter(([, value]) => !isBlank(value)));
    setResult(await accountsApi.jobClosingSearch(query)); setSearched(boxes); setTicked({});
  };
  const during = async (place, work) => {
    setNote({ search: '', change: '' }); setIsBusy(true);
    try { await work(); } catch (error) { say(place, errorMessage(error)); }
    setIsBusy(false);
  };
  const search = () => {
    const problem = searchProblem(filters);
    if (problem) { say('search', problem); return; }
    // the Remarks box is emptied by a search, as on iCAFFE
    during('search', async () => { await run(filters); setRemarks(''); });
  };

  const change = (send, textOf) => {
    const problem = changeProblem(remarks, rows, ticked);
    if (problem) { say('change', problem); return; }
    during('change', async () => {
      const answer = await send({ jobNos: rows.filter((row) => ticked[row.jobNo]).map((row) => row.jobNo), remarks });
      await run(searched);
      setRemarks('');
      say('change', textOf(answer));
    });
  };
  const close = () => change(accountsApi.jobClosingClose, (answer) => [
    'Closed - ' + plural(answer.closed, 'job') + (answer.alreadyClosed ? ' (' + answer.alreadyClosed + ' closed already)' : '') + '.',
    answer.withoutEntries.length ? 'No invoice or expense in the books for: ' + answer.withoutEntries.join(', ') : '',
  ].filter(Boolean).join(' '));
  const open = () => change(accountsApi.jobClosingOpen, (answer) => 'Re-opened - ' + plural(answer.opened, 'job') + (answer.notClosed ? ' (' + answer.notClosed + ' not closed)' : ''));

  return { filters, setBox, units, partyList, result, rows, ticked, tick, tickAll, isAllTicked, remarks, setRemarks, search, close, open, note, isBusy };
}
