// The tabs of Consumable Stock: stock now, the register of slips, one item's ledger, consumption, and the items.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, Checkbox, DataTable, DateInput, Field, Input, SelectBox } from '@/components/ui';
import { rupees, ukDate } from '../PurchaseParts/purchaseFormat';
import { IN_TYPES, TYPE_TEXT, consumableApi, qtyText } from './consumableApi';
import { consumptionToExcel, entriesToExcel, ledgerToExcel, stockToExcel } from './consumableExcel';

const day = (value) => (value ? ukDate(value) : '');
const monthStart = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
};

function Bar({ children }) {
  return <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">{children}</div>;
}

function Grid({ columns, rows, loading, empty, rowClassName, rowKey }) {
  return (
    <Card>
      <CardContent className="tw:p-3 tw:md:p-5">
        <DataTable columns={columns} rows={rows} rowKey={rowKey} rowClassName={rowClassName} emptyText={loading ? 'Loading...' : empty} className="tw:text-entry" />
      </CardContent>
    </Card>
  );
}

const excel = async (make) => {
  try {
    await make();
  } catch (error) {
    toast.error(`Could not make the Excel file: ${error.message}`);
  }
};

// loads a list whenever one of `deps` changes; `reload` loads again
function useList(load, deps) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const reload = async () => {
    setLoading(true);
    try {
      setRows(await load());
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not load');
    }
    setLoading(false);
  };
  useEffect(() => { reload(); }, deps);
  return { rows, loading, reload };
}

/** Stock now at each branch, low stock in red. */
export function StockTab({ branch, refreshKey }) {
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const { rows, loading, reload } = useList(() => consumableApi.stock({ branch }), [branch, refreshKey]);
  const needle = search.trim().toLowerCase();
  const shown = rows.filter((row) => (!lowOnly || row.low) && (!needle || `${row.name} ${row.category || ''} ${row.branch}`.toLowerCase().includes(needle)));
  const lowCount = rows.filter((row) => row.low).length;
  const columns = [
    { key: 'name', header: 'Item', cell: (row) => <><b>{row.name}</b>{row.category && <div className="tw:text-[11px] tw:text-muted-foreground">{row.category}</div>}</> },
    { key: 'branch', header: 'Branch' },
    { key: 'inQty', header: 'In', align: 'right', cell: (row) => qtyText(row.inQty) },
    { key: 'outQty', header: 'Out', align: 'right', cell: (row) => qtyText(row.outQty) },
    {
      key: 'balance', header: 'In Stock', align: 'right',
      cell: (row) => <b className={row.low ? 'tw:text-destructive' : ''}>{qtyText(row.balance)} {row.unit}</b>,
    },
    { key: 'minLevel', header: 'Minimum', align: 'right', cell: (row) => (row.minLevel ? `${qtyText(row.minLevel)} ${row.unit}` : '-') },
    { key: 'rate', header: 'Avg Rate', align: 'right', cell: (row) => rupees(row.rate) },
    { key: 'value', header: 'Value', align: 'right', cell: (row) => rupees(row.value) },
    { key: 'low', header: '', cell: (row) => (row.low ? <Badge variant="danger">LOW - ORDER</Badge> : null) },
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <Bar>
        <Field label="Search" layout="col">
          <Input leftIcon={Search} data-allow-text="" className="tw:w-full tw:sm:w-[240px]" placeholder="Item, category, branch..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </Field>
        <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:pb-1.5 tw:text-entry">
          <Checkbox checked={lowOnly} onCheckedChange={(checked) => setLowOnly(checked === true)} /> Low stock only
        </label>
        {lowCount > 0 && <Badge variant="danger" className="tw:mb-1">{lowCount} item(s) low</Badge>}
        <span className="tw:pb-1.5 tw:text-[11px] tw:text-muted-foreground">Stock value {rupees(shown.reduce((sum, row) => sum + row.value, 0))}</span>
        <div className="tw:ml-auto tw:flex tw:gap-2">
          <Button onClick={reload}><RefreshCw /> Refresh</Button>
          <Button onClick={() => (shown.length ? excel(() => stockToExcel(shown)) : toast.error('Nothing to export'))}><Download className="tw:text-success" /> Export Excel</Button>
        </div>
      </Bar>
      <Grid columns={columns} rows={shown} loading={loading} empty="No consumable items yet: add them on the Items tab"
        rowKey={(row) => `${row.itemId}|${row.branch}`} rowClassName={(row) => (row.low ? 'tw:bg-destructive/5' : '')} />
    </div>
  );
}

const TYPE_OPTIONS = [
  { value: 'ALL', label: 'All' }, { value: 'IN', label: 'Stock In' }, { value: 'ISSUE', label: 'Issue' },
  { value: 'TRANSFER', label: 'Transfer' }, { value: 'ADJUST', label: 'Physical Count' },
];

/** Every slip line with its reference; a whole slip can be deleted with the Delete right. */
export function RegisterTab({ branch, refreshKey, mayDelete }) {
  const [filters, setFilters] = useState({ type: 'ALL', from: monthStart(), to: '', search: '' });
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  const { rows, loading, reload } = useList(() => consumableApi.entries({ ...filters, branch }), [branch, refreshKey, filters.type, filters.from, filters.to]);
  const needle = filters.search.trim().toLowerCase();
  const shown = rows.filter((row) => !needle || [row.itemName, row.refNo, row.issuedTo, row.department, row.vendorName, row.billNo, row.poNumber]
    .some((value) => String(value || '').toLowerCase().includes(needle)));
  const remove = async (refNo) => {
    if (!window.confirm(`Delete the whole slip ${refNo}? This can not be undone.`)) return;
    try {
      await consumableApi.deleteSlip(refNo);
      toast.success(`${refNo} deleted`);
      reload();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not delete');
    }
  };
  const columns = [
    { key: 'refNo', header: 'Ref No.', cell: (row) => <b className="tw:text-primary">{row.refNo}</b> },
    { key: 'entryDate', header: 'Date', cell: (row) => day(row.entryDate) },
    { key: 'type', header: 'Type', cell: (row) => <Badge variant={IN_TYPES.includes(row.type) ? 'success' : 'warning'}>{TYPE_TEXT[row.type] || row.type}</Badge> },
    { key: 'itemName', header: 'Item' },
    { key: 'qty', header: 'Qty', align: 'right', cell: (row) => `${IN_TYPES.includes(row.type) ? '+' : '-'}${qtyText(row.qty)} ${row.unit}` },
    { key: 'branch', header: 'Branch' },
    {
      key: 'party', header: 'To / From', className: 'tw:whitespace-normal',
      cell: (row) => [row.issuedTo, row.department, row.vendorName, row.billNo && `Bill ${row.billNo}`, row.poNumber].filter(Boolean).join(' - '),
    },
    { key: 'amount', header: 'Amount', align: 'right', cell: (row) => rupees(row.amount) },
    { key: 'remarks', header: 'Remarks', className: 'tw:whitespace-normal', cell: (row) => [row.purpose, row.remarks].filter(Boolean).join(' - ') },
    { key: 'doneBy', header: 'Done By' },
    ...(mayDelete ? [{
      key: 'delete', header: '',
      cell: (row) => (row.refNo && !row.poItemId ? <Button size="icon-sm" variant="ghost" title={`Delete ${row.refNo}`} aria-label={`Delete ${row.refNo}`} onClick={() => remove(row.refNo)}><Trash2 className="tw:text-destructive" /></Button> : null),
    }] : []),
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <Bar>
        <Field label="Type" layout="col"><SelectBox className="tw:w-36" options={TYPE_OPTIONS} value={filters.type} onValueChange={set('type')} /></Field>
        <Field label="From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
        <Field label="To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
        <Field label="Search" layout="col">
          <Input leftIcon={Search} data-allow-text="" className="tw:w-full tw:sm:w-[220px]" placeholder="Item, ref, employee, vendor..." value={filters.search} onChange={(event) => set('search')(event.target.value)} />
        </Field>
        <div className="tw:ml-auto tw:flex tw:gap-2">
          <Button onClick={reload}><RefreshCw /> Refresh</Button>
          <Button onClick={() => (shown.length ? excel(() => entriesToExcel(shown)) : toast.error('Nothing to export'))}><Download className="tw:text-success" /> Export Excel</Button>
        </div>
      </Bar>
      <Grid columns={columns} rows={shown} loading={loading} empty="No entries" />
    </div>
  );
}

/** One item's ins and outs with the running balance. */
export function LedgerTab({ branch, items, refreshKey }) {
  const [filters, setFilters] = useState({ itemId: '', from: '', to: '' });
  const [ledger, setLedger] = useState(null);
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  useEffect(() => {
    if (!filters.itemId) { setLedger(null); return; }
    consumableApi.ledger({ ...filters, branch }).then(setLedger).catch((error) => toast.error(errorMessage(error) || 'Could not load'));
  }, [filters.itemId, filters.from, filters.to, branch, refreshKey]);
  const unit = ledger ? ledger.item.unit : '';
  const columns = [
    { key: 'entryDate', header: 'Date', cell: (row) => day(row.entryDate) },
    { key: 'refNo', header: 'Ref No.' },
    { key: 'type', header: 'Type', cell: (row) => TYPE_TEXT[row.type] || row.type },
    { key: 'branch', header: 'Branch' },
    { key: 'party', header: 'To / From', className: 'tw:whitespace-normal', cell: (row) => [row.issuedTo, row.department, row.vendorName].filter(Boolean).join(' - ') },
    { key: 'inQty', header: 'In', align: 'right', cell: (row) => (row.inQty ? qtyText(row.inQty) : '') },
    { key: 'outQty', header: 'Out', align: 'right', cell: (row) => (row.outQty ? qtyText(row.outQty) : '') },
    { key: 'balance', header: 'Balance', align: 'right', cell: (row) => <b>{qtyText(row.balance)} {unit}</b> },
    { key: 'remarks', header: 'Remarks', className: 'tw:whitespace-normal' },
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <Bar>
        <Field label="Item" layout="col">
          <SelectBox className="tw:w-64" placeholder="Pick the item" options={items.map((item) => ({ value: String(item.id), label: `${item.name} (${item.unit})` }))}
            value={filters.itemId} onValueChange={(value) => set('itemId')(value || '')} />
        </Field>
        <Field label="From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
        <Field label="To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
        {ledger && <span className="tw:pb-1.5 tw:text-entry">Opening <b>{qtyText(ledger.opening)}</b>, Closing <b>{qtyText(ledger.closing)} {unit}</b></span>}
        {ledger && <Button className="tw:ml-auto" onClick={() => excel(() => ledgerToExcel(ledger))}><Download className="tw:text-success" /> Export Excel</Button>}
      </Bar>
      <Grid columns={columns} rows={ledger ? ledger.rows : []} empty={filters.itemId ? 'No entries in these dates' : 'Pick an item to see its ledger'} />
    </div>
  );
}

const BY_OPTIONS = [
  { value: 'department', label: 'Department' }, { value: 'employee', label: 'Employee' }, { value: 'branch', label: 'Branch' }, { value: 'item', label: 'Item' },
];

/** What was issued between two dates, by department, employee, branch or item. */
export function ConsumptionTab({ branch, refreshKey }) {
  const [filters, setFilters] = useState({ by: 'department', from: monthStart(), to: '' });
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  const { rows, loading } = useList(() => consumableApi.consumption({ ...filters, branch }), [branch, refreshKey, filters.by, filters.from, filters.to]);
  const groupTitle = BY_OPTIONS.find((option) => option.value === filters.by).label;
  const columns = [
    ...(filters.by === 'item' ? [] : [{ key: 'group', header: groupTitle, cell: (row) => <b>{row.group}</b> }]),
    { key: 'item', header: 'Item' },
    { key: 'qty', header: 'Qty', align: 'right', cell: (row) => `${qtyText(row.qty)} ${row.unit}` },
    { key: 'value', header: 'Value', align: 'right', cell: (row) => rupees(row.value) },
    { key: 'slips', header: 'Slips', align: 'right' },
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <Bar>
        <Field label="By" layout="col"><SelectBox className="tw:w-36" options={BY_OPTIONS} value={filters.by} onValueChange={set('by')} /></Field>
        <Field label="From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
        <Field label="To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
        <span className="tw:pb-1.5 tw:text-entry">Total <b>{rupees(rows.reduce((sum, row) => sum + row.value, 0))}</b></span>
        <Button className="tw:ml-auto" onClick={() => (rows.length ? excel(() => consumptionToExcel(rows, groupTitle)) : toast.error('Nothing to export'))}>
          <Download className="tw:text-success" /> Export Excel
        </Button>
      </Bar>
      <Grid columns={columns} rows={rows} loading={loading} empty="Nothing issued in these dates" rowKey={(row) => `${row.group}|${row.itemId}`} />
    </div>
  );
}

/** The item list: add and edit with the Create / Edit right, delete (never used items only) with Delete. */
export function ItemsTab({ items, rights, onEdit, onChanged }) {
  const remove = async (item) => {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    try {
      await consumableApi.deleteItem(item.id);
      toast.success(`${item.name} deleted`);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not delete');
    }
  };
  const columns = [
    { key: 'name', header: 'Item', cell: (item) => <b>{item.name}</b> },
    { key: 'unit', header: 'Unit' },
    { key: 'category', header: 'Category' },
    { key: 'minLevel', header: 'Minimum Level', align: 'right', cell: (item) => (Number(item.minLevel) ? qtyText(item.minLevel) : '-') },
    { key: 'isActive', header: 'Active', cell: (item) => (item.isActive ? <Badge variant="success">ACTIVE</Badge> : <Badge variant="secondary">NOT ACTIVE</Badge>) },
    {
      key: 'action', header: '',
      cell: (item) => (
        <div className="tw:flex tw:gap-1.5">
          {rights.edit && <Button size="sm" onClick={() => onEdit(item)}><Pencil /> Edit</Button>}
          {rights.delete && <Button size="sm" variant="destructive" onClick={() => remove(item)}><Trash2 /> Delete</Button>}
        </div>
      ),
    },
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      {rights.create && <div><Button variant="default" onClick={() => onEdit(null)}><Plus /> New Item</Button></div>}
      <Grid columns={columns} rows={items} empty="No items yet" />
    </div>
  );
}
