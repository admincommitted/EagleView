import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { lookup } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { LEDGER_READ_ONLY, blankLedger, groupPath } from '../mastersData';
import { ledgerScreenProblem } from '../ledgerAccountBoxes';

const LIST_LIMIT = 1000;
const SEARCH_DELAY_MS = 250;
const RETRY_DELAY_MS = 1200;
const LIST_TRIES = 3;
// what the account's windows write on the account itself: the default address and bank, and the net opening balance
const WRITTEN_BY_WINDOWS = ['openingBalance', 'balanceType', 'address', 'state', 'pinCode', 'country', 'contactPerson', 'phone', 'email', 'gstin', 'isGstApplicable', 'bankName', 'bankAccount', 'bankIfsc'];

// the account list (left) and the account form (right) of Ledger Account; the open account is ?ledger= in the URL
export default function useLedgerAccount() {
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState({ total: 0, rows: [] });
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [flag, setFlag] = useState('');
  const [groups, setGroups] = useState([]);
  const [tdsSections, setTdsSections] = useState([]);
  const [allLedgers, setAllLedgers] = useState([]);
  const [form, setForm] = useState(() => blankLedger(params.get('group') || ''));
  const [info, setInfo] = useState(null);
  const [msg, setMsg] = useState('');

  const loadList = async (tries = LIST_TRIES) => {
    try {
      setList(await accountsApi.mastersLedgers({ q: query, groupId: groupFilter, flag, limit: LIST_LIMIT }));
    } catch {
      if (tries > 1) setTimeout(() => loadList(tries - 1), RETRY_DELAY_MS);
    }
  };
  useEffect(() => { const timer = setTimeout(loadList, SEARCH_DELAY_MS); return () => clearTimeout(timer); }, [query, groupFilter, flag]);

  useEffect(() => {
    const loadMasters = async () => {
      try { setGroups(await accountsApi.mastersGroupsTree()); } catch { /* the group list stays empty */ }
      try { setTdsSections(await accountsApi.mastersTdsSchedule()); } catch { /* the TDS list stays empty */ }
      setAllLedgers(await lookup('ledgers'));
    };
    loadMasters();
  }, []);

  // "Saved" / "Updated" has to outlive the reading of the saved account that follows it
  const noteAfterOpen = useRef('');
  const openRound = useRef(0);
  const open = async (id) => {
    const round = ++openRound.current;
    const note = noteAfterOpen.current;
    noteAfterOpen.current = '';
    try {
      const ledger = await accountsApi.mastersLedger(id);
      // the boxes were cleared, or another account was asked for, while this one was being read
      if (round !== openRound.current) return;
      setInfo(ledger); setMsg(note);
      const opened = { ...blankLedger(), ...Object.fromEntries(Object.entries(ledger).map(([key, value]) => [key, value == null ? '' : value])) };
      // a limit typed before the Credit Limit window existed is shown there as a Company Wide limit
      if (!opened.creditLimits.length && Number(opened.creditLimit) > 0) opened.creditLimits = [{ companyWide: 1, branchCode: '', limit: opened.creditLimit, block: 0 }];
      setForm(opened);
    } catch (error) {
      if (round === openRound.current) setMsg(errorMessage(error));
    }
  };
  // after a row of one of the account's windows was saved: its lists and balance are read again, and what is being
  // typed in the other boxes stays
  const refresh = async () => {
    if (!form.id) return;
    try {
      const ledger = await accountsApi.mastersLedger(form.id);
      setInfo(ledger);
      setForm((old) => ({ ...old, ...Object.fromEntries(WRITTEN_BY_WINDOWS.map((key) => [key, ledger[key] == null ? '' : ledger[key]])) }));
    } catch (error) {
      setMsg(errorMessage(error));
    }
  };
  const ledgerParam = params.get('ledger');
  useEffect(() => {
    if (ledgerParam) { open(ledgerParam); return; }
    // no account in the address (Clear, Delete, Back): a read still under way is dropped, and an account that a late
    // read put back in the boxes is taken out again
    openRound.current += 1;
    setInfo(null);
    setForm((old) => (old.id ? { ...blankLedger(), accountType: old.accountType || 'Personal' } : old));
  }, [ledgerParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups]);
  const pathOf = (group) => groupPath(group, byId);
  const group = byId.get(Number(form.groupId));
  const isParty = !!group && /sundry (debtors|creditors)/i.test(pathOf(group));

  const setField = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const showLedger = (id) => { const next = new URLSearchParams(params); next.set('ledger', id); setParams(next); };

  // the boxes are emptied; the choice between a Personal A/c and a Ledger A/c stays (kind: the choice was just changed)
  const clear = (kind) => {
    openRound.current += 1;
    setForm({ ...blankLedger(groupFilter || ''), accountType: typeof kind === 'string' ? kind : form.accountType || 'Personal' }); setInfo(null); setMsg('');
    const next = new URLSearchParams(params); next.delete('ledger'); next.delete('group'); setParams(next);
  };

  // the account names the pickers of this screen offer, read again once an account is saved or deleted
  const reloadNames = async () => setAllLedgers(await lookup('ledgers', true));

  const save = async () => {
    setMsg('');
    const problem = ledgerScreenProblem(form);
    if (problem) { setMsg(problem); return; }
    const body = { ...form };
    LEDGER_READ_ONLY.forEach((key) => delete body[key]);
    try {
      if (form.id) {
        await accountsApi.mastersUpdateLedger(form.id, body);
        setMsg('Updated');
        noteAfterOpen.current = 'Updated';
        open(form.id);
      } else {
        const created = await accountsApi.mastersCreateLedger(body);
        setMsg('Saved');
        if (created && created.id) { noteAfterOpen.current = 'Saved'; showLedger(created.id); }
      }
      reloadNames();
      loadList();
    } catch (error) {
      setMsg('Not saved: ' + errorMessage(error));
    }
  };

  // an account switched off earlier is put back in use (the screen has no Active tick any more)
  const switchOn = async () => {
    try {
      await accountsApi.mastersUpdateLedger(form.id, { isActive: 1 });
      noteAfterOpen.current = 'Updated';
      open(form.id);
      loadList();
    } catch (error) {
      setMsg('Not saved: ' + errorMessage(error));
    }
  };

  const remove = async () => {
    if (!form.id) return;
    if (!(await askConfirm({ title: 'Delete account', message: 'Delete account "' + form.name + '"?', okLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await accountsApi.mastersDeleteLedger(form.id);
      reloadNames(); loadList(); clear(); setMsg('Deleted');
    } catch (error) {
      setMsg('Not deleted: ' + errorMessage(error));
    }
  };

  return {
    list, query, setQuery, groupFilter, setGroupFilter, flag, setFlag, groups, tdsSections, allLedgers, form, setForm, info, msg,
    selectedId: form.id, group, isParty, pathOf, setField, showLedger, open, refresh, clear, save, remove, switchOn,
  };
}
