// The assets recorded in the user's own name, so he sees what he holds and can raise a ticket on any of them.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { LifeBuoy, RefreshCw } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, DataTable } from '@/components/ui';
import { ukDate } from '../PurchaseParts/purchaseFormat';
import { helpdeskApi } from './helpdeskApi';

export default function MyAssets({ userName, refreshKey, onRaise }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      setRows(await helpdeskApi.myAssets());
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not load your assets');
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, [refreshKey]);

  const columns = [
    { key: 'tag', header: 'Asset Code', cell: (row) => <b className="tw:text-primary">{row.tag}</b> },
    { key: 'name', header: 'Asset', className: 'tw:whitespace-normal', cell: (row) => <span className="tw:font-semibold">{row.name}</span> },
    { key: 'category', header: 'Category' },
    { key: 'brand', header: 'Brand / Model', className: 'tw:whitespace-normal' },
    { key: 'serialNo', header: 'Serial No.' },
    // the machine's IP address, computer name ... - what IT asks for on the phone
    {
      key: 'machine', header: 'IP / Computer Name', className: 'tw:whitespace-normal',
      cell: (row) => (row.machine || []).filter((line) => ['ipAddress', 'computerName'].includes(line.key)).map((line) => <div key={line.key} title={line.label}>{line.value}</div>),
    },
    { key: 'branch', header: 'Branch', cell: (row) => [row.branch, row.location].filter(Boolean).join(' - ') },
    { key: 'assignedDate', header: 'With You Since', cell: (row) => (row.assignedDate ? ukDate(row.assignedDate) : '') },
    { key: 'openTickets', header: 'Open Tickets', cell: (row) => (row.openTickets ? <Badge variant="warning">{row.openTickets} open</Badge> : <span className="tw:text-muted-foreground">None</span>) },
    {
      key: 'raise', header: '', align: 'right',
      cell: (row) => <Button size="sm" variant="default" title={`Raise a ticket about ${row.tag}`} onClick={() => onRaise(row)}><LifeBuoy /> Raise Ticket</Button>,
    },
  ];

  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <span className="tw:text-entry tw:normal-case">
          These are the assets recorded in your name{userName ? <> (<b>{userName}</b>)</> : ''} in Asset &amp; Stock. Press Raise Ticket beside the one that has a problem.
        </span>
        <Button className="tw:ml-auto" title="Load the list again" aria-label="Load the list again" onClick={load} disabled={loading}><RefreshCw /></Button>
      </div>
      <Card>
        <CardContent className="tw:p-3 tw:md:p-5">
          <DataTable columns={columns} rows={rows} className="tw:text-entry"
            emptyText={loading ? 'Loading...' : 'No asset is recorded in your name. If you hold one, ask the admin to write your name on it in Asset & Stock exactly as it is in your login - or raise the ticket with New Ticket and search for the asset there.'} />
        </CardContent>
      </Card>
    </div>
  );
}
