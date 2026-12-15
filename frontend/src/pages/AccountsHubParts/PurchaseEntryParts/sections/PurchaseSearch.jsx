// The Search tab of a purchase screen: From / To, Dr / Cr with an amount, Status and Bill Type as on iCAFFE, then the
// bills and credit notes found. A click opens one in its own tab for Modify / Delete / Print.
import { useEffect, useState } from 'react';
import { FileText, Printer, RotateCcw, Search } from 'lucide-react';
import { Checkbox } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { ActionBar, Badge, Box, Btn, Grid, Money, fmtDate, statusTone, todayIso } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { printReport } from '../../ReportsDeskParts/reportOutput';
import { downloadWord, printVouchers } from '../../VoucherEntryParts/entryPrints';
import { blankOf, isBlank } from '../../MastersDeskParts/sections/MasterCrud';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { CREDIT_NOTE, PURCHASE_SCREENS, searchBoxes } from '../purchaseEntryBoxes';

const SEARCH_LIMIT = 500;
const MONTH_DAYS = 30;
const DAY_MS = 86400000;
const daysAgo = (days) => new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);

export function PurchaseSearch({ screen, look, onOpen, activeId, refreshKey }) {
  const { title, isTrade } = PURCHASE_SCREENS[screen];
  const boxes = searchBoxes(screen);
  const blank = () => ({ ...blankOf(boxes), from: daysAgo(MONTH_DAYS), to: todayIso() });
  const [filters, setFilters] = useState(blank);
  const [rows, setRows] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  // Select For Print: the bills ticked in the list
  const [ticked, setTicked] = useState({});
  const tickedIds = (rows || []).filter((row) => ticked[row.id]).map((row) => row.id);
  const kindName = (row) => (row.kind === CREDIT_NOTE ? 'Credit Note' : isTrade ? 'Trade Invoice' : 'Non Trade Invoice');

  const run = async () => {
    setIsBusy(true); setMessage('');
    try {
      setRows(await accountsApi.purchaseEntrySearch(screen, Object.fromEntries(Object.entries(filters).filter(([, value]) => !isBlank(value)))));
    } catch (error) {
      setRows([]); setMessage(errorMessage(error));
    }
    setIsBusy(false);
  };
  // a bill saved, changed or deleted in the other tabs: a list that is on the screen is read again
  useEffect(() => { if (refreshKey && rows) run(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => { setFilters(blank()); setRows(null); setMessage(''); setTicked({}); };
  // the ticked bills, each on its own page: one print, or one Word file
  const withTicked = async (output) => {
    setMessage('');
    try {
      output(await Promise.all(tickedIds.map((id) => accountsApi.voucherDeskVoucher(id))));
    } catch (error) {
      setMessage(errorMessage(error));
    }
  };
  const printTicked = () => withTicked((vouchers) => { if (!printVouchers(vouchers)) setMessage('Allow pop-ups for this site to print'); });
  const wordTicked = () => withTicked((vouchers) => downloadWord(vouchers, title.toLowerCase().replace(/\W+/g, '_') + '_bills'));
  const print = () => printReport({
    title, period: fmtDate(filters.from) + ' to ' + fmtDate(filters.to), scope: 'All', totals: {}, totalKeys: [],
    cols: [['voucherNumber', 'Voucher No'], ['date', 'Date'], ['type', 'Bill Type'], ['invoiceNo', 'Invoice No'], ['invoiceDate', 'Invoice Date'], ['partyName', 'Party'], ['amount', 'Amount'], ['status', 'Status'], ['narration', 'Narration']].map(([key, label]) => ({ key, label })),
    rows: (rows || []).map((row) => ({ ...row, date: fmtDate(row.date), invoiceDate: fmtDate(row.invoiceDate), type: kindName(row) })),
  });

  return (
    <Box title={'Search ' + title} className="tw:bg-card">
      <BoxGrid boxes={boxes} idPrefix="ps" look={look} valueOf={(box) => filters[box.key]} onChange={(box, value) => setFilters((old) => ({ ...old, [box.key]: value }))} />
      <div className="tw:mt-2.5">
        <ActionBar note={message}>
          <Btn kind="primary" onClick={run} disabled={isBusy}><Search /> Search</Btn>
          <Btn kind="clear" onClick={clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={print} disabled={!rows || !rows.length}><Printer /> Print Grid</Btn>
          <Btn onClick={printTicked} disabled={!tickedIds.length}><Printer /> Print Selected{tickedIds.length ? ' (' + tickedIds.length + ')' : ''}</Btn>
          <Btn onClick={wordTicked} disabled={!tickedIds.length}><FileText /> Word Format</Btn>
          {rows && <span className="tw:ml-auto tw:text-entry tw:font-bold">{rows.length >= SEARCH_LIMIT ? 'First 500 bills - narrow the search to see the rest' : rows.length + ' bills'}</span>}
        </ActionBar>
      </div>
      {rows && (
        <div className="tw:mt-2.5">
          <Grid title="Bills" maxHeight={420} rows={rows} rowKey={(row) => row.id} activeKey={activeId} onRow={(row) => onOpen(row.id)} empty="No bill for this search"
            cols={[
              // a click on the tick does not open the bill
              { label: 'Select For Print', w: 110, render: (row) => (
                <span onClick={(event) => event.stopPropagation()}>
                  <Checkbox id={'pp-' + row.id} aria-label={'Select ' + row.voucherNumber + ' for print'} checked={Boolean(ticked[row.id])} onCheckedChange={(checked) => setTicked((old) => ({ ...old, [row.id]: checked === true }))} />
                </span>
              ) },
              { label: 'Voucher No.', render: (row) => <b className="tw:text-head">{row.voucherNumber}</b> },
              { label: 'Date', render: (row) => fmtDate(row.date) },
              { label: 'Bill Type', render: kindName },
              { label: 'Invoice No', render: (row) => row.invoiceNo || '' },
              { label: 'Invoice Date', render: (row) => fmtDate(row.invoiceDate) },
              { label: 'Party', wrap: true, render: (row) => row.partyName },
              { label: 'Amount', right: true, render: (row) => <Money v={row.amount} /> },
              { label: 'Status', render: (row) => <><Badge tone={statusTone(row.status)}>{row.status}</Badge>{row.isHeld ? <Badge tone="warn">Hold</Badge> : null}</> },
              { label: 'Narration', wrap: true, render: (row) => <span className="tw:text-muted-foreground">{row.narration || ''}</span> },
            ]} />
        </div>
      )}
    </Box>
  );
}
