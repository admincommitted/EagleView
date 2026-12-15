import { useEffect, useState } from 'react';
import { errorMessage } from '@/services/axiosInstance';
import { askConfirm } from '@/components/common/askConfirm';
import { accountsApi } from '../../accountsApi';
import { fyId, lookup } from '../../ui';
import { ALL, blankClose, blankList, monthNameOf, monthsNamed } from '../monthClosingBoxes';

const WORDS = { close: ['Closed', 'Close'], open: ['Re-opened', 'Open'] };

/** Month Closing: Month Close (Closed / Open of one month, or of the whole year) and the Closed Month List. */
export function useMonthClosing() {
  const [years, setYears] = useState([]);
  const [form, setForm] = useState(() => blankClose(fyId()));
  const [listBoxes, setListBoxes] = useState(() => blankList(fyId()));
  const [rows, setRows] = useState(null);
  const [note, setNote] = useState({ close: '', list: '' });
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const loadYears = async () => {
      const list = await lookup('years');
      setYears(list);
      // the year of the top bar, else the latest one
      const first = (list.find((year) => String(year.id) === String(fyId())) || list[0] || {}).id || '';
      setForm((old) => (old.yearId ? old : { ...old, yearId: first }));
      setListBoxes((old) => (old.yearId ? old : { ...old, yearId: first }));
    };
    loadYears();
  }, []);

  const yearName = (yearId) => { const year = years.find((entry) => String(entry.id) === String(yearId)) || {}; return year.code || year.name || ''; };
  const say = (place, text) => setNote({ close: '', list: '', [place]: text });
  const setBox = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const setListBox = (key, value) => setListBoxes((old) => ({ ...old, [key]: value }));
  const during = async (place, work) => {
    setNote({ close: '', list: '' }); setIsBusy(true);
    try { await work(); } catch (error) { say(place, errorMessage(error)); }
    setIsBusy(false);
  };

  const runList = async (boxes) => {
    const answer = await accountsApi.monthClosingList(boxes.yearId);
    setRows(monthsNamed(answer.months, boxes.month).filter((month) => month.isClosed)
      .map((month) => ({ id: month.month, year: yearName(boxes.yearId), monthName: monthNameOf(month), branch: ALL, division: ALL, closedBy: month.closedBy, closedOn: month.closedOn })));
  };
  const search = () => {
    if (!listBoxes.yearId) { say('list', 'Please Select Financial Year'); return; }
    if (!listBoxes.month) { say('list', 'Please Select Month'); return; }
    during('list', () => runList(listBoxes));
  };

  // Closed / Open of the month picked, or of all twelve when none is
  const change = async (action) => {
    if (!form.scope) { say('close', 'Please select Scope'); return; }
    if (!form.yearId) { say('close', 'Please Select Financial Year'); return; }
    const [done, verb] = WORDS[action];
    const what = form.month ? form.month + ' of ' + yearName(form.yearId) : 'all twelve months of ' + yearName(form.yearId);
    if (!form.month && !(await askConfirm({ title: verb + ' the whole year', message: verb + ' ' + what + '?', okLabel: verb + ' all twelve months', tone: action === 'close' ? 'danger' : undefined }))) return;
    await during('close', async () => {
      const months = monthsNamed((await accountsApi.monthClosingList(form.yearId)).months, form.month).filter((month) => month.isClosed !== (action === 'close'));
      for (const month of months) await accountsApi.hubSetMonthState(month.month, action);
      if (rows) await runList(listBoxes);
      say('close', months.length ? done + ' - ' + what : done + ' - nothing to change: ' + what + (action === 'close' ? ' is closed already' : ' is open already'));
    });
  };

  return { look: { years }, form, setBox, listBoxes, setListBox, rows, search, close: () => change('close'), open: () => change('open'), note, isBusy };
}
