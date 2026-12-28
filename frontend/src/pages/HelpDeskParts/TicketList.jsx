// A list of tickets - my own, the desk's or all - with its filters and the four cards above it.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, Clock, Download, Inbox, RefreshCw, Search, UserX } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, DataTable, DateInput, Field, Input, SelectBox, StatCard } from '@/components/ui';
import { ukDate } from '../PurchaseParts/purchaseFormat';
import { helpdeskApi } from './helpdeskApi';
import { ticketsToExcel } from './helpdeskExcel';
import { STATUS_FILTERS, STATUS_TEXT, TYPE_OPTIONS, ageText, cardsOf, lateText, priorityBadge, priorityText, statusBadge } from './helpdeskText';

const ALL_TYPES = [{ value: 'ALL', label: 'IT and Admin' }, ...TYPE_OPTIONS];
const EMPTY_TEXT = {
  mine: 'You have no ticket here. Press New Ticket to raise one.',
  desk: 'No ticket is waiting for the desk.',
  all: 'No ticket found.',
};

export default function TicketList({ scope, branch, refreshKey, onOpen }) {
  // my own list keeps a resolved ticket in sight until I say it is done; the desk starts with what is still to do
  const firstStatus = scope === 'mine' ? 'ACTIVE' : 'LIVE';
  const [filters, setFilters] = useState({ status: firstStatus, type: 'ALL', search: '', from: '', to: '' });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));

  const load = async () => {
    setLoading(true);
    try {
      setRows(await helpdeskApi.tickets({ scope, status: filters.status, type: filters.type, branch: scope === 'mine' ? '' : branch, search: filters.search.trim(), from: filters.from, to: filters.to }));
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not load the tickets');
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, [scope, branch, refreshKey, filters.status, filters.type, filters.from, filters.to]);

  const toExcel = async () => {
    if (!rows.length) { toast.error('There is no ticket in the list to put in Excel'); return; }
    try {
      await ticketsToExcel(rows);
    } catch (error) {
      toast.error(`Could not make the Excel file: ${error.message}`);
    }
  };

  const cards = cardsOf(rows);
  const columns = [
    { key: 'ticketNo', header: 'Ticket', cell: (row) => <b className="tw:text-primary">{row.ticketNo}</b> },
    { key: 'createdAt', header: 'Raised', cell: (row) => ukDate(row.createdAt) },
    {
      key: 'subject', header: 'Problem', className: 'tw:whitespace-normal',
      cell: (row) => <><span className="tw:font-semibold">{row.subject}</span><div className="tw:text-[11px] tw:normal-case tw:text-muted-foreground">{row.type} / {row.categoryName || 'No category'}{row.assetTag ? ` - ${row.assetTag}` : ''}</div></>,
    },
    { key: 'priority', header: 'Priority', cell: (row) => <Badge variant={priorityBadge(row.priority)}>{priorityText(row.priority)}</Badge> },
    { key: 'status', header: 'Status', cell: (row) => <Badge variant={statusBadge(row.status)}>{STATUS_TEXT[row.status] || row.status}</Badge> },
    ...(scope === 'mine' ? [] : [{ key: 'createdByName', header: 'Raised By' }, { key: 'branch', header: 'Branch' }]),
    { key: 'assignedToName', header: 'Given To', cell: (row) => row.assignedToName || <span className="tw:text-muted-foreground">Nobody yet</span> },
    {
      key: 'ageDays', header: 'Waiting', align: 'right',
      cell: (row) => {
        if (['RESOLVED', 'CLOSED'].includes(row.status)) return '-';
        return row.overdueHours > 0 ? <><Badge variant="danger" title={`Past its time by ${lateText(row.overdueHours)}`}>Late {lateText(row.overdueHours)}</Badge> {ageText(row.ageDays)}</> : ageText(row.ageDays);
      },
    },
  ];

  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      {scope !== 'mine' && (
        <div className="tw:grid tw:grid-cols-[repeat(auto-fit,minmax(min(170px,100%),1fr))] tw:gap-2">
          <StatCard tone="primary" icon={Inbox} label="Not yet resolved" value={cards.open} />
          <StatCard tone={cards.unassigned ? 'warning' : 'success'} icon={UserX} label="Given to nobody" value={cards.unassigned} />
          <StatCard tone={cards.urgent ? 'danger' : 'success'} icon={AlertTriangle} label="Urgent" value={cards.urgent} />
          <StatCard tone={cards.late ? 'danger' : 'success'} icon={Clock} label="Past their time (late)" value={cards.late} />
        </div>
      )}
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <Field label="Status" layout="col"><SelectBox className="tw:w-44" options={STATUS_FILTERS} value={filters.status} onValueChange={(value) => set('status')(value || firstStatus)} /></Field>
        <Field label="For" layout="col"><SelectBox className="tw:w-36" options={ALL_TYPES} value={filters.type} onValueChange={(value) => set('type')(value || 'ALL')} /></Field>
        <Field label="Raised From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
        <Field label="Raised To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
        <Field label="Search" layout="col" className="tw:min-w-[200px] tw:flex-1">
          <Input placeholder="TICKET NO, PROBLEM, PERSON OR ASSET" value={filters.search} onChange={(event) => set('search')(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') load(); }} />
        </Field>
        <Button onClick={load} disabled={loading}><Search /> Search</Button>
        <Button title="Load the list again" aria-label="Load the list again" onClick={load} disabled={loading}><RefreshCw /></Button>
        <Button title="The tickets of this list as an Excel file" onClick={toExcel} disabled={loading}><Download /> Excel</Button>
      </div>
      <Card>
        <CardContent className="tw:p-3 tw:md:p-5">
          <DataTable columns={columns} rows={rows} onRowClick={(row) => onOpen(row.id)} rowTitle="Open the ticket"
            rowClassName={(row) => (row.priority === 'URGENT' && !['RESOLVED', 'CLOSED'].includes(row.status) ? 'tw:bg-destructive/5 tw:cursor-pointer' : 'tw:cursor-pointer')}
            emptyText={loading ? 'Loading...' : EMPTY_TEXT[scope]} className="tw:text-entry" />
        </CardContent>
      </Card>
    </div>
  );
}
