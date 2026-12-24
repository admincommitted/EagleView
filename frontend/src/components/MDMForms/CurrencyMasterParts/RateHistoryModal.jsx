import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Badge, Button, DataTable, DateInput, Field, Modal, SelectBox, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { mastersFormApi } from '../masterKit/masterRecordsApi';
import { ACTION_LABELS, dashDay, saveChangesExcel, saveRatesExcel, whenText } from './rateHistoryExcel';

// "Rate History" of the Currency master: the rates CBIC notified (kept by the server for every notification), and the
// record of every change of a rate in the master - who, when, from what to what.
const ALL = 'All currencies';
const ACTION_VARIANTS = { EDIT: 'warning', ADD: 'success', DELETE: 'danger', CBIC: 'info', MARKET: 'neutral' };

function Before({ before, after, show = (value) => value }) {
  const text = (value) => (value === null || value === undefined || value === '' ? '-' : show(value));
  if (before === after) return text(after);
  return <><span className="tw:text-muted-foreground tw:line-through">{text(before)}</span> <b>{text(after)}</b></>;
}

const RATE_COLUMNS = [
  { key: 'currencyCode', header: 'Currency', className: 'tw:font-semibold' },
  { key: 'currencyName', header: 'Name' },
  { key: 'importRate', header: 'Import Rate', align: 'right' },
  { key: 'exportRate', header: 'Export Rate', align: 'right' },
  { key: 'effectiveDate', header: 'In Force From', align: 'center', cell: (row) => dashDay(row.effectiveDate) },
  { key: 'notificationNo', header: 'Notification No' },
];

const CHANGE_COLUMNS = [
  { key: 'createdAt', header: 'When', className: 'tw:whitespace-nowrap', cell: (row) => whenText(row.createdAt) },
  { key: 'changedBy', header: 'Changed By', cell: (row) => row.changedBy || '-' },
  { key: 'currencyCode', header: 'Currency', className: 'tw:font-semibold' },
  { key: 'action', header: 'What', cell: (row) => <Badge variant={ACTION_VARIANTS[row.action] || 'neutral'}>{ACTION_LABELS[row.action] || row.action}</Badge> },
  { key: 'importRate', header: 'Import Rate', align: 'right', cell: (row) => <Before before={row.oldImportRate} after={row.newImportRate} /> },
  { key: 'exportRate', header: 'Export Rate', align: 'right', cell: (row) => <Before before={row.oldExportRate} after={row.newExportRate} /> },
  { key: 'effective', header: 'Effective Date', align: 'center', cell: (row) => <Before before={row.oldEffectiveDate} after={row.newEffectiveDate} show={dashDay} /> },
  {
    key: 'notification', header: 'Notification No', className: 'tw:whitespace-normal',
    cell: (row) => <><Before before={row.oldNotificationNo} after={row.newNotificationNo} />{row.note && <div className="tw:text-[11px] tw:text-muted-foreground">{row.note}</div>}</>,
  },
];

// the rows of one list, read again when a filter changes; an answer that comes late for an older filter is dropped
function useRows(read, filters) {
  const [state, setState] = useState({ rows: [], loading: true, error: '' });
  const filterKey = JSON.stringify(filters);
  useEffect(() => {
    let isCurrent = true;
    setState((current) => ({ ...current, loading: true, error: '' }));
    read(JSON.parse(filterKey))
      .then((reply) => isCurrent && setState({ rows: reply.rows, loading: false, error: '' }))
      .catch((error) => isCurrent && setState({ rows: [], loading: false, error: errorMessage(error) }));
    return () => { isCurrent = false; };
  }, [read, filterKey]);
  return state;
}

function HistoryTable({ columns, list, emptyText, onExcel, children }) {
  const text = list.loading ? 'Loading...' : emptyText;
  return (
    <div className="tw:flex tw:flex-col tw:gap-3 tw:pt-3">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3">
        {children}
        <Button variant="success" className="tw:ml-auto" disabled={list.loading || !list.rows.length} onClick={() => onExcel(list.rows)}><Download /> Excel ({list.rows.length})</Button>
      </div>
      {list.error
        ? <p role="alert" className="tw:m-0 tw:rounded-md tw:bg-destructive/10 tw:p-2.5 tw:text-entry tw:font-semibold tw:text-destructive">Could not read the history: {list.error}</p>
        : <div className="tw:max-h-[55vh] tw:overflow-auto"><DataTable columns={columns} rows={list.rows} emptyText={text} /></div>}
    </div>
  );
}

export default function RateHistoryModal({ currencies, startCode, onClose }) {
  const [code, setCode] = useState(startCode || '');
  const [date, setDate] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const rates = useRows(mastersFormApi.currencyRateHistory, { code, date });
  const changes = useRows(mastersFormApi.currencyRateChanges, { code, from, to });
  const options = useMemo(() => (currencies || [])
    .filter((currency) => currency.currencyCode)
    .map((currency) => ({ value: currency.currencyCode, label: `${currency.currencyCode} - ${currency.currencyName}` }))
    .sort((a, b) => a.label.localeCompare(b.label)), [currencies]);

  const currencyBox = (
    <Field layout="col" label="Currency" className="tw:w-[240px]">
      <SelectBox className="tw:w-full" options={options} clearable clearLabel={ALL} placeholder={ALL} value={code} onValueChange={(value) => setCode(value || '')} />
    </Field>
  );

  return (
    <Modal open onClose={onClose} title="Rate History" width={1080} footer={<Button onClick={onClose}>Close</Button>}>
      <Tabs defaultValue="rates">
        <TabsList>
          <TabsTrigger value="rates">CBIC Rates</TabsTrigger>
          <TabsTrigger value="changes">Changes in the Master</TabsTrigger>
        </TabsList>
        <TabsContent value="rates">
          <HistoryTable columns={RATE_COLUMNS} list={rates} onExcel={saveRatesExcel} emptyText={date ? 'No CBIC rate kept for that day' : 'No CBIC rates kept yet'}>
            {currencyBox}
            <Field layout="col" label="In force on" className="tw:w-[170px]"><DateInput value={date} onValueChange={(day) => setDate(day || '')} /></Field>
          </HistoryTable>
        </TabsContent>
        <TabsContent value="changes">
          <HistoryTable columns={CHANGE_COLUMNS} list={changes} onExcel={saveChangesExcel} emptyText="No change recorded">
            {currencyBox}
            <Field layout="col" label="Changed from" className="tw:w-[170px]"><DateInput value={from} onValueChange={(day) => setFrom(day || '')} /></Field>
            <Field layout="col" label="Changed to" className="tw:w-[170px]"><DateInput value={to} onValueChange={(day) => setTo(day || '')} /></Field>
          </HistoryTable>
        </TabsContent>
      </Tabs>
    </Modal>
  );
}
