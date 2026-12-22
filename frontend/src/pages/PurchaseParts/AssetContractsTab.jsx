// Contracts: AMC, extended warranty, insurance, rent / lease and others with an end date, each covering one or
// more assets; and Renewals: every date coming due on the assets in one list.
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, Checkbox, DataTable, DateInput, Field, Input, Modal, SelectBox, Textarea } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import FilePicker from './FilePicker';
import { writeSheet } from './assetStock';
import { rupees, ukDate } from './purchaseFormat';

const day = (value) => (value ? ukDate(value) : '');
const TYPES = ['AMC', 'WARRANTY', 'INSURANCE', 'RENT', 'LEASE', 'OTHER'];
const TYPE_TEXT = { AMC: 'AMC', WARRANTY: 'Extended Warranty', INSURANCE: 'Insurance', RENT: 'Rent', LEASE: 'Lease', OTHER: 'Other' };
const today = () => new Date().toISOString().slice(0, 10);

function DaysLeft({ days }) {
  if (days < 0) return <Badge variant="danger">ENDED {-days}d ago</Badge>;
  if (days <= 30) return <Badge variant="warning">{days} days left</Badge>;
  return <span className="tw:text-[11px] tw:text-muted-foreground">{days} days left</span>;
}

function ContractDialog({ contract, assets, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    contractType: 'AMC', vendorName: '', contractNo: '', startDate: '', endDate: '', amount: '', visitsPerYear: '', contactName: '', contactPhone: '', remarks: '',
    isActive: true, ...(contract ? Object.fromEntries(Object.entries(contract).map(([key, value]) => [key, value ?? ''])) : {}),
  }));
  const [ticked, setTicked] = useState(() => new Set((contract ? contract.assets : []).map((asset) => asset.id)));
  const [search, setSearch] = useState('');
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const needle = search.trim().toLowerCase();
  const shown = assets.filter((asset) => asset.status !== 'DISCARDED' && (!needle || [asset.assetTag, asset.assetName, asset.category, asset.branch, asset.serialNo]
    .some((value) => String(value || '').toLowerCase().includes(needle)))).slice(0, 300);
  const toggle = (id) => setTicked((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const save = async () => {
    const body = new FormData();
    ['contractType', 'vendorName', 'contractNo', 'startDate', 'endDate', 'amount', 'visitsPerYear', 'contactName', 'contactPhone', 'remarks'].forEach((key) => body.append(key, form[key] ?? ''));
    body.append('isActive', String(form.isActive !== false));
    body.append('assetIds', [...ticked].join(','));
    if (file) body.append('document', file);
    setSaving(true);
    try {
      await purchaseApi.saveAssetContract(contract ? contract.id : null, body);
      toast.success('Contract saved');
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
      setSaving(false);
    }
  };
  const text = (key, label) => <Field label={label} layout="col"><Input data-allow-text="" value={form[key]} onChange={(event) => set(key)(event.target.value)} /></Field>;
  return (
    <Modal open title={contract ? 'Edit Contract' : 'New AMC / Insurance / Contract'} width={880} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Saving...' : `Save (${ticked.size} asset(s))`}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <div className="tw:grid tw:grid-cols-2 tw:gap-3 tw:md:grid-cols-4">
          <Field label="Type" layout="col"><SelectBox options={TYPES.map((value) => ({ value, label: TYPE_TEXT[value] }))} value={form.contractType} onValueChange={(value) => set('contractType')(value || 'AMC')} /></Field>
          {text('vendorName', 'Vendor / Company')}
          {text('contractNo', 'Contract / Policy No.')}
          <Field label="Amount (Rs)" layout="col"><Input inputMode="decimal" value={String(form.amount)} onChange={(event) => set('amount')(event.target.value.replace(/[^\d.]/g, ''))} /></Field>
          <Field label="Start Date" layout="col"><DateInput value={form.startDate} onValueChange={set('startDate')} /></Field>
          <Field label="End Date *" layout="col"><DateInput value={form.endDate} onValueChange={set('endDate')} /></Field>
          <Field label="Visits per Year" layout="col"><Input inputMode="numeric" value={String(form.visitsPerYear)} onChange={(event) => set('visitsPerYear')(event.target.value.replace(/\D/g, ''))} /></Field>
          {text('contactName', 'Contact Person')}
          {text('contactPhone', 'Contact Phone')}
          <Field label="Document (optional)" layout="col"><FilePicker accept="image/*,application/pdf" file={file} onFile={setFile} /></Field>
        </div>
        <Field label="Remarks" layout="col"><Textarea rows={2} data-allow-text="" value={form.remarks} onChange={(event) => set('remarks')(event.target.value)} /></Field>
        {contract && (
          <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-entry">
            <Checkbox checked={form.isActive !== false} onCheckedChange={(checked) => set('isActive')(checked === true)} /> Active (untick once renewed or stopped)
          </label>
        )}
        <div className="tw:flex tw:items-end tw:gap-2">
          <b className="tw:text-entry">Assets covered: {ticked.size}</b>
          <Input leftIcon={Search} data-allow-text="" className="tw:ml-auto tw:w-64" placeholder="Find code, name, category..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <div className="tw:max-h-64 tw:overflow-auto tw:rounded-md tw:border tw:border-border">
          {shown.map((asset) => (
            <label key={asset.id} className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:border-b tw:border-border/60 tw:px-2 tw:py-1 tw:text-entry tw:hover:bg-accent">
              <Checkbox checked={ticked.has(asset.id)} onCheckedChange={() => toggle(asset.id)} />
              <b className="tw:text-primary">{asset.assetTag}</b> {asset.assetName}
              <span className="tw:ml-auto tw:text-[11px] tw:text-muted-foreground">{asset.category} · {asset.branch}</span>
            </label>
          ))}
        </div>
      </div>
    </Modal>
  );
}

export function AssetContractsTab({ assets, refreshKey }) {
  const [filters, setFilters] = useState({ status: 'ACTIVE', type: 'ALL' });
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const load = () => purchaseApi.assetContracts({ status: filters.status, type: filters.type }).then(setRows).catch((error) => toast.error(errorMessage(error) || 'Could not load'));
  useEffect(() => { load(); }, [filters.status, filters.type, refreshKey]);
  const remove = async (row) => {
    if (!window.confirm(`Delete this ${TYPE_TEXT[row.contractType]} of ${row.vendorName || ''}?`)) return;
    try {
      await purchaseApi.deleteAssetContract(row.id);
      load();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not delete');
    }
  };
  const columns = [
    { key: 'contractType', header: 'Type', cell: (row) => <b>{TYPE_TEXT[row.contractType] || row.contractType}</b> },
    { key: 'vendorName', header: 'Vendor', cell: (row) => <>{row.vendorName}{row.contactName && <div className="tw:text-[11px] tw:text-muted-foreground">{row.contactName} {row.contactPhone}</div>}</> },
    { key: 'contractNo', header: 'No.' },
    { key: 'assets', header: 'Assets', className: 'tw:whitespace-normal', cell: (row) => row.assets.map((asset) => asset.assetTag).join(', ') },
    { key: 'endDate', header: 'Period', cell: (row) => `${day(row.startDate)}${row.startDate ? ' - ' : ''}${day(row.endDate)}` },
    { key: 'daysLeft', header: '', cell: (row) => (row.isActive ? <DaysLeft days={row.daysLeft} /> : <Badge variant="secondary">NOT ACTIVE</Badge>) },
    { key: 'amount', header: 'Amount', align: 'right', cell: (row) => (row.amount == null ? '' : rupees(row.amount)) },
    {
      key: 'action', header: '',
      cell: (row) => (
        <div className="tw:flex tw:gap-1.5">
          {row.documentUrl && <a href={row.documentUrl} target="_blank" rel="noreferrer" className="tw:self-center tw:text-[11px] tw:text-primary">Document</a>}
          <Button size="sm" onClick={() => setEditing(row)}><Pencil /> Edit</Button>
          <Button size="icon-sm" variant="ghost" title="Delete" aria-label="Delete the contract" onClick={() => remove(row)}><Trash2 className="tw:text-destructive" /></Button>
        </div>
      ),
    },
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <Field label="Show" layout="col"><SelectBox className="tw:w-32" options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'ALL', label: 'All' }]} value={filters.status} onValueChange={(value) => setFilters((current) => ({ ...current, status: value || 'ACTIVE' }))} /></Field>
        <Field label="Type" layout="col"><SelectBox className="tw:w-40" options={[{ value: 'ALL', label: 'All' }, ...TYPES.map((value) => ({ value, label: TYPE_TEXT[value] }))]} value={filters.type} onValueChange={(value) => setFilters((current) => ({ ...current, type: value || 'ALL' }))} /></Field>
        <span className="tw:pb-1.5 tw:text-[11px] tw:text-muted-foreground">{rows.length} contract(s), {rupees(rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0))}</span>
        <Button variant="default" className="tw:ml-auto" onClick={() => setEditing({})}><Plus /> New Contract</Button>
      </div>
      <Card><CardContent className="tw:p-3 tw:md:p-5"><DataTable columns={columns} rows={rows} emptyText="No contracts" className="tw:text-entry" /></CardContent></Card>
      {editing && <ContractDialog contract={editing.id ? editing : null} assets={assets} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

const DAY_OPTIONS = [{ value: '30', label: 'Next 30 days' }, { value: '60', label: 'Next 60 days' }, { value: '90', label: 'Next 90 days' }, { value: '180', label: 'Next 180 days' }, { value: '365', label: 'Next 1 year' }];

/** Every date coming due (and those already passed): warranty, AMC, insurance, PUC, stamping, licences, rent, services. */
export function RenewalsTab({ branch, onOpen, refreshKey }) {
  const [days, setDays] = useState('60');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      setRows(await purchaseApi.assetExpiries({ days, branch }));
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not load');
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, [days, branch, refreshKey]);
  const over = useMemo(() => rows.filter((row) => row.daysLeft < 0).length, [rows]);
  const columns = [
    { key: 'date', header: 'Due On', cell: (row) => <b>{day(row.date)}</b> },
    { key: 'daysLeft', header: '', cell: (row) => <DaysLeft days={row.daysLeft} /> },
    { key: 'label', header: 'What' },
    { key: 'assetTag', header: 'Asset', className: 'tw:whitespace-normal', cell: (row) => <><b className="tw:text-primary">{row.assetTag}</b> {row.assetName}</> },
    { key: 'assignedTo', header: 'With' },
    { key: 'branch', header: 'Branch' },
  ];
  const excel = async () => {
    try {
      await writeSheet(`Asset_Renewals_${today()}.xlsx`, 'Renewals', ['Due On', 'Days Left', 'What', 'Asset Code', 'Asset', 'With', 'Branch'],
        rows.map((row) => [day(row.date), row.daysLeft, row.label, row.assetTag, row.assetName, row.assignedTo, row.branch]));
    } catch (error) {
      toast.error(`Could not make the Excel file: ${error.message}`);
    }
  };
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <Field label="Coming Due In" layout="col"><SelectBox className="tw:w-40" options={DAY_OPTIONS} value={days} onValueChange={(value) => setDays(value || '60')} /></Field>
        <span className="tw:pb-1.5 tw:text-[11px] tw:text-muted-foreground">{rows.length} date(s){over ? `, ${over} already passed` : ''}</span>
        <div className="tw:ml-auto tw:flex tw:gap-2">
          <Button onClick={load} disabled={loading}><RefreshCw /> Refresh</Button>
          <Button onClick={() => (rows.length ? excel() : toast.error('Nothing to export'))}><Download className="tw:text-success" /> Export Excel</Button>
        </div>
      </div>
      <Card><CardContent className="tw:p-3 tw:md:p-5">
        <DataTable columns={columns} rows={rows} rowKey="key" onRowClick={(row) => row.assetId && onOpen(row.assetId)}
          rowClassName={(row) => (row.daysLeft < 0 ? 'tw:bg-destructive/5' : '')} emptyText={loading ? 'Loading...' : 'Nothing coming due'} className="tw:text-entry" />
      </CardContent></Card>
    </div>
  );
}
