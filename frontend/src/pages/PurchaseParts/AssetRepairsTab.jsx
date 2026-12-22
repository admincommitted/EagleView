import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, RefreshCw, Wrench } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, DataTable, DateInput, Field, SelectBox } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import { repairsToExcel } from './assetStock';
import { rupees, ukDate } from './purchaseFormat';

const STATUS_OPTIONS = [{ value: 'OPEN', label: 'With Vendor' }, { value: 'CLOSED', label: 'Back' }, { value: 'ALL', label: 'All' }];
const showDay = (value) => (value ? ukDate(value) : '');
const todayIso = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const overdue = (row) => row.status === 'OPEN' && row.expectedDate && row.expectedDate < todayIso();

/** Repairs: what is with a vendor now (and since when), what came back at what cost, and its Excel. */
export default function AssetRepairsTab({ onBack, refreshKey }) {
  const [filters, setFilters] = useState({ status: 'OPEN', from: '', to: '' });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));

  const load = async () => {
    setLoading(true);
    try {
      setRows(await purchaseApi.assetRepairs(filters));
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not load the repairs');
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, [filters.status, filters.from, filters.to, refreshKey]);

  const spent = rows.reduce((sum, row) => sum + (Number(row.cost) || 0), 0);
  const columns = [
    { key: 'assetTag', header: 'Asset', cell: (row) => <><b className="tw:text-primary">{row.assetTag}</b> {row.assetName}</> },
    { key: 'assignedTo', header: 'With' },
    { key: 'vendorName', header: 'Vendor' },
    { key: 'problem', header: 'Problem', className: 'tw:whitespace-normal' },
    { key: 'sentDate', header: 'Sent On', cell: (row) => showDay(row.sentDate) },
    {
      key: 'expectedDate', header: 'Expected Back',
      cell: (row) => <span className={overdue(row) ? 'tw:font-bold tw:text-destructive' : ''}>{showDay(row.expectedDate)}{overdue(row) ? ' (late)' : ''}</span>,
    },
    { key: 'returnDate', header: 'Back On', cell: (row) => showDay(row.returnDate) },
    { key: 'cost', header: 'Cost', cell: (row) => (row.cost == null ? '' : rupees(row.cost)) },
    { key: 'remarks', header: 'Remarks', className: 'tw:whitespace-normal' },
    {
      key: 'action', header: '',
      cell: (row) => (row.status === 'OPEN'
        ? <Button size="sm" variant="success" onClick={() => onBack(row)}><Wrench /> Back from Repair</Button>
        : <Badge variant="success">BACK</Badge>),
    },
  ];

  const exportExcel = async () => {
    if (!rows.length) { toast.error('Nothing to export'); return; }
    try {
      await repairsToExcel(rows);
    } catch (error) {
      toast.error(`Could not make the Excel file: ${error.message}`);
    }
  };

  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <Field label="Status" layout="col"><SelectBox className="tw:w-32" options={STATUS_OPTIONS} value={filters.status} onValueChange={set('status')} /></Field>
        <Field label="Sent From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
        <Field label="To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
        <Button onClick={load} disabled={loading}><RefreshCw /> Refresh</Button>
        <span className="tw:text-[11px] tw:text-muted-foreground">{rows.length} repair(s){spent ? `, cost ${rupees(spent)}` : ''}</span>
        <Button className="tw:ml-auto" onClick={exportExcel}><Download className="tw:text-success" /> Export Excel</Button>
      </div>
      <Card>
        <CardContent className="tw:p-3 tw:md:p-5">
          <DataTable columns={columns} rows={rows} emptyText={loading ? 'Loading...' : 'No repairs'} className="tw:text-entry" />
        </CardContent>
      </Card>
    </div>
  );
}
