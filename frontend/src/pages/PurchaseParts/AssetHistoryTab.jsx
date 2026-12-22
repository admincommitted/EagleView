import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, RefreshCw } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, DataTable, DateInput, Field, Input, SelectBox } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import { HISTORY_COLUMNS } from './AssetDialogs';
import { ACTION_TEXT, historyToExcel } from './assetStock';

const ACTION_OPTIONS = [{ value: 'ALL', label: 'All' }, ...Object.entries(ACTION_TEXT).map(([value, label]) => ({ value, label }))];
const COLUMNS = [
  HISTORY_COLUMNS[0],
  { key: 'asset', header: 'Asset', cell: (row) => <><b className="tw:text-primary">{row.assetTag}</b> {row.assetName}</> },
  ...HISTORY_COLUMNS.slice(1),
];

// the first of this month to today
const monthStart = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
};

/** Assignment History: who got which asset when, between two dates, for a department / employee, and its Excel. */
export default function AssetHistoryTab() {
  const [filters, setFilters] = useState({ from: monthStart(), to: '', action: 'ALL', department: '', person: '' });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));

  const load = async (current = filters) => {
    setLoading(true);
    try {
      const params = { from: current.from, to: current.to, department: current.department, person: current.person, action: current.action === 'ALL' ? '' : current.action };
      const list = await purchaseApi.assetHistory(params);
      setRows(Array.isArray(list) ? list : []);
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not read the history');
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const exportExcel = async () => {
    if (!rows.length) { toast.error('Nothing to export'); return; }
    try {
      await historyToExcel(rows);
    } catch (error) {
      toast.error(`Could not make the Excel file: ${error.message}`);
    }
  };

  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <Field label="From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
        <Field label="To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
        <Field label="Action" layout="col"><SelectBox className="tw:w-36" options={ACTION_OPTIONS} value={filters.action} onValueChange={set('action')} /></Field>
        <Field label="Department" layout="col">
          <Input data-allow-text="" className="tw:w-40" value={filters.department} onChange={(event) => set('department')(event.target.value)} />
        </Field>
        <Field label="Employee" layout="col">
          <Input data-allow-text="" className="tw:w-44" value={filters.person} onChange={(event) => set('person')(event.target.value)} />
        </Field>
        <Button variant="default" onClick={() => load()} disabled={loading}><RefreshCw /> {loading ? 'Loading...' : 'Show'}</Button>
        <Button onClick={exportExcel}><Download className="tw:text-success" /> Export Excel</Button>
        <Badge variant="info" className="tw:ml-auto tw:text-[11px]">Rows: {rows.length}</Badge>
      </div>
      <Card>
        <CardContent className="tw:p-3">
          <DataTable columns={COLUMNS} rows={rows} emptyText="No history for these filters." className="tw:text-entry" />
        </CardContent>
      </Card>
    </div>
  );
}
