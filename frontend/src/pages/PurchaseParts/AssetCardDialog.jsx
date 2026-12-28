// The asset card: everything about one asset - details, photos (a phone camera works here), documents, contracts,
// service log, repairs and history. A scanned QR label opens this.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Camera, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, DataTable, DateInput, Field, Input, Modal, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import { DetailList } from './DetailFields';
import { HISTORY_COLUMNS } from './AssetDialogs';
import { rupees, ukDate } from './purchaseFormat';
import { helpdeskApi } from '../HelpDeskParts/helpdeskApi';
import { STATUS_TEXT, statusBadge } from '../HelpDeskParts/helpdeskText';

const day = (value) => (value ? ukDate(value) : '');
const TABS = [
  { value: 'details', label: 'Details' }, { value: 'photos', label: 'Photos' }, { value: 'documents', label: 'Documents' },
  { value: 'contracts', label: 'AMC / Insurance' }, { value: 'service', label: 'Service Log' }, { value: 'repairs', label: 'Repairs' },
  { value: 'tickets', label: 'Tickets' }, { value: 'history', label: 'History' },
];

function Pair({ label, value }) {
  if (!value && value !== 0) return null;
  return <div className="tw:text-entry"><span className="tw:text-muted-foreground">{label}:</span> <b>{value}</b></div>;
}

function Photos({ asset, onChanged }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const add = async (files) => {
    if (!files.length) return;
    const form = new FormData();
    [...files].forEach((file) => form.append('photos', file));
    setBusy(true);
    try {
      await purchaseApi.addAssetPhotos(asset.id, form);
      toast.success(`${files.length} photo(s) added`);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Photo upload failed');
    }
    setBusy(false);
  };
  const remove = async (url) => {
    if (!window.confirm('Remove this photo?')) return;
    try {
      await purchaseApi.removeAssetPhoto(asset.id, url);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not remove');
    }
  };
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div>
        {/* capture opens the camera on a phone; on a computer it is a normal file picker */}
        <input ref={input} type="file" accept="image/*" capture="environment" multiple hidden onChange={(event) => { add(event.target.files); event.target.value = ''; }} />
        <Button disabled={busy} onClick={() => input.current.click()}><Camera className="tw:text-primary" /> {busy ? 'Uploading...' : 'Add Photos'}</Button>
      </div>
      {!asset.photos.length && <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">No photos yet.</p>}
      <div className="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] tw:gap-2">
        {asset.photos.map((url) => (
          <div key={url} className="tw:relative tw:overflow-hidden tw:rounded-md tw:border tw:border-border">
            <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={asset.assetName} className="tw:block tw:h-32 tw:w-full tw:object-cover" /></a>
            <Button size="icon-sm" variant="ghost" className="tw:absolute tw:top-1 tw:right-1 tw:bg-card/80" title="Remove the photo" aria-label="Remove the photo" onClick={() => remove(url)}><Trash2 className="tw:text-destructive" /></Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Documents({ asset, onChanged }) {
  const input = useRef(null);
  const [name, setName] = useState('');
  const add = async (file) => {
    if (!file) return;
    const form = new FormData();
    form.append('name', name || file.name);
    form.append('document', file);
    try {
      await purchaseApi.addAssetDocument(asset.id, form);
      setName('');
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Upload failed');
    }
  };
  const remove = async (url) => {
    if (!window.confirm('Remove this document?')) return;
    try {
      await purchaseApi.removeAssetDocument(asset.id, url);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not remove');
    }
  };
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-2">
        <Field label="Document Name" layout="col">
          <Input data-allow-text="" className="tw:w-64" placeholder="RC, Insurance Policy, Warranty Card, Stamping Certificate ..." value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={(event) => { add(event.target.files[0]); event.target.value = ''; }} />
        <Button onClick={() => input.current.click()}><FileUp className="tw:text-primary" /> Upload</Button>
      </div>
      {asset.billUrl && <a href={asset.billUrl} target="_blank" rel="noreferrer" className="tw:text-entry tw:text-primary">Bill / Warranty (uploaded earlier)</a>}
      {!asset.documents.length && <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">No documents yet.</p>}
      {asset.documents.map((document) => (
        <div key={document.url} className="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:border-b tw:border-border tw:py-1 tw:text-entry">
          <a href={document.url} target="_blank" rel="noreferrer" className="tw:font-semibold tw:text-primary">{document.name}</a>
          <span className="tw:ml-auto tw:text-[11px] tw:text-muted-foreground">{day(document.addedOn)}</span>
          <Button size="icon-sm" variant="ghost" title="Remove" aria-label="Remove the document" onClick={() => remove(document.url)}><Trash2 className="tw:text-destructive" /></Button>
        </div>
      ))}
    </div>
  );
}

function ServiceLog({ asset, services, onChanged }) {
  const [form, setForm] = useState(null);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => {
    try {
      await purchaseApi.addAssetService(asset.id, form);
      toast.success('Service line saved');
      setForm(null);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
    }
  };
  const remove = async (row) => {
    if (!window.confirm(`Delete the ${row.serviceType} line of ${day(row.serviceDate)}?`)) return;
    try {
      await purchaseApi.deleteAssetService(row.id);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not delete');
    }
  };
  const columns = [
    { key: 'serviceDate', header: 'Date', cell: (row) => day(row.serviceDate) },
    { key: 'serviceType', header: 'Work' },
    { key: 'vendorName', header: 'Vendor' },
    { key: 'reading', header: 'Reading' },
    { key: 'cost', header: 'Cost', cell: (row) => (row.cost == null ? '' : rupees(row.cost)) },
    { key: 'nextDueDate', header: 'Next Due', cell: (row) => day(row.nextDueDate) },
    { key: 'remarks', header: 'Remarks', className: 'tw:whitespace-normal' },
    { key: 'x', header: '', cell: (row) => <Button size="icon-sm" variant="ghost" title="Delete" aria-label="Delete the line" onClick={() => remove(row)}><Trash2 className="tw:text-destructive" /></Button> },
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      {!form && <div><Button onClick={() => setForm({ serviceType: '', serviceDate: '', vendorName: '', cost: '', reading: '', nextDueDate: '', remarks: '' })}><Plus /> Add Service</Button></div>}
      {form && (
        <div className="tw:grid tw:grid-cols-2 tw:items-end tw:gap-2 tw:rounded-md tw:border tw:border-border tw:p-2.5 tw:md:grid-cols-4">
          <Field label="Work Done" layout="col"><Input data-allow-text="" placeholder="Service, Gas filling, Battery, Calibration ..." value={form.serviceType} onChange={(event) => set('serviceType')(event.target.value)} /></Field>
          <Field label="Date" layout="col"><DateInput value={form.serviceDate} onValueChange={set('serviceDate')} /></Field>
          <Field label="Vendor" layout="col"><Input data-allow-text="" value={form.vendorName} onChange={(event) => set('vendorName')(event.target.value)} /></Field>
          <Field label="Cost (Rs)" layout="col"><Input inputMode="decimal" value={form.cost} onChange={(event) => set('cost')(event.target.value.replace(/[^\d.]/g, ''))} /></Field>
          <Field label="Reading (km / hours)" layout="col"><Input data-allow-text="" value={form.reading} onChange={(event) => set('reading')(event.target.value)} /></Field>
          <Field label="Next Due (alert)" layout="col"><DateInput value={form.nextDueDate} onValueChange={set('nextDueDate')} /></Field>
          <Field label="Remarks" layout="col"><Input data-allow-text="" value={form.remarks} onChange={(event) => set('remarks')(event.target.value)} /></Field>
          <div className="tw:flex tw:gap-2"><Button variant="default" onClick={save}>Save</Button><Button onClick={() => setForm(null)}>Cancel</Button></div>
        </div>
      )}
      <DataTable columns={columns} rows={services} emptyText="No service lines yet" className="tw:text-entry" />
    </div>
  );
}

const CONTRACT_COLUMNS = [
  { key: 'contractType', header: 'Type', cell: (row) => <b>{row.contractType}</b> },
  { key: 'vendorName', header: 'Vendor' },
  { key: 'contractNo', header: 'No.' },
  { key: 'startDate', header: 'From', cell: (row) => day(row.startDate) },
  { key: 'endDate', header: 'Till', cell: (row) => day(row.endDate) },
  { key: 'amount', header: 'Amount', cell: (row) => (row.amount == null ? '' : rupees(row.amount)) },
  { key: 'isActive', header: '', cell: (row) => (row.isActive ? null : <Badge variant="secondary">ENDED</Badge>) },
  { key: 'doc', header: '', cell: (row) => (row.documentUrl ? <a href={row.documentUrl} target="_blank" rel="noreferrer" className="tw:text-primary">Document</a> : null) },
];
const REPAIR_COLUMNS = [
  { key: 'sentDate', header: 'Sent', cell: (row) => day(row.sentDate) },
  { key: 'vendorName', header: 'Vendor' },
  { key: 'problem', header: 'Problem', className: 'tw:whitespace-normal' },
  { key: 'returnDate', header: 'Back', cell: (row) => day(row.returnDate) },
  { key: 'cost', header: 'Cost', cell: (row) => (row.cost == null ? '' : rupees(row.cost)) },
  { key: 'status', header: '', cell: (row) => <Badge variant={row.status === 'OPEN' ? 'warning' : 'success'}>{row.status === 'OPEN' ? 'WITH VENDOR' : 'BACK'}</Badge> },
];

const TICKET_COLUMNS = [
  { key: 'ticketNo', header: 'Ticket', cell: (row) => <a href={`/helpdesk?ticket=${row.id}`} title="Open the ticket on the Help Desk" className="tw:font-bold tw:text-primary">{row.ticketNo}</a> },
  { key: 'createdAt', header: 'Raised', cell: (row) => day(row.createdAt) },
  { key: 'subject', header: 'Problem', className: 'tw:whitespace-normal' },
  { key: 'createdByName', header: 'Raised By' },
  { key: 'status', header: 'Status', cell: (row) => <Badge variant={statusBadge(row.status)}>{STATUS_TEXT[row.status] || row.status}</Badge> },
  { key: 'assignedToName', header: 'Resolved By', cell: (row) => (['RESOLVED', 'CLOSED'].includes(row.status) ? row.assignedToName || '' : '') },
  { key: 'resolution', header: 'What Was Done', className: 'tw:whitespace-normal' },
];

/** The Help Desk tickets raised on this asset - its trouble history beside the repairs and the service log. */
function AssetTickets({ assetId }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    helpdeskApi.assetTickets(assetId).then(setRows).catch((error) => { toast.error(errorMessage(error) || 'Could not load the tickets'); setRows([]); });
  }, [assetId]);
  return <DataTable columns={TICKET_COLUMNS} rows={rows || []} emptyText={rows ? 'No ticket was raised on this asset' : 'Loading...'} className="tw:text-entry" />;
}

export default function AssetCardDialog({ assetId, onClose, onEdit, onChanged }) {
  const [card, setCard] = useState(null);
  const [tab, setTab] = useState('details');
  const load = () => purchaseApi.assetCard(assetId).then(setCard).catch((error) => { toast.error(errorMessage(error) || 'Could not open the asset'); onClose(); });
  useEffect(() => { load(); }, [assetId]);
  const changed = () => { load(); if (onChanged) onChanged(); };
  if (!card) return <Modal open title="Asset" width={900} onClose={onClose}><p className="tw:p-6 tw:text-center tw:text-muted-foreground">Loading...</p></Modal>;
  const { asset, category } = card;
  return (
    <Modal open title={`${asset.assetTag || ''} - ${asset.assetName}`} width={960} onClose={onClose}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
          <Badge variant="info">{category ? category.name : asset.category || 'General'}</Badge>
          <Badge variant={asset.status === 'ASSIGNED' ? 'success' : asset.status === 'DISCARDED' ? 'danger' : 'info'}>{String(asset.status).replace('_', ' ')}</Badge>
          {asset.ownership && asset.ownership !== 'OWN' && <Badge variant="warning">{asset.ownership}</Badge>}
          {onEdit && <Button size="sm" className="tw:ml-auto" onClick={() => onEdit(asset)}><Pencil /> Edit Details</Button>}
        </div>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="tw:flex-wrap">
            {TABS.map((entry) => <TabsTrigger key={entry.value} value={entry.value}>{entry.label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        {tab === 'details' && (
          <div className="tw:flex tw:flex-col tw:gap-3">
            <div className="tw:grid tw:grid-cols-2 tw:gap-x-6 tw:gap-y-1 tw:md:grid-cols-3">
              <Pair label="Brand" value={asset.brand} /><Pair label="Model" value={asset.model} /><Pair label="Serial No." value={asset.serialNo} />
              <Pair label="Branch" value={asset.branch} /><Pair label="Location" value={asset.location} />
              <Pair label="With" value={[asset.assignedTo, asset.assignedDepartment].filter(Boolean).join(' - ')} />
              <Pair label="Value" value={asset.purchaseValue ? rupees(asset.purchaseValue) : ''} /><Pair label="Inward" value={day(asset.inwardDate)} />
              <Pair label="Vendor" value={asset.vendorName} /><Pair label="Bill No." value={asset.billNo} />
              <Pair label="Warranty Till" value={day(asset.warrantyExpiryDate)} />
              <Pair label="Quantity" value={asset.quantity > 1 ? asset.quantity : ''} />
              {asset.ownership !== 'OWN' && <><Pair label="Rented From" value={asset.rentVendor} /><Pair label="Rent / Month" value={asset.rentAmount ? rupees(asset.rentAmount) : ''} /><Pair label="Agreement Till" value={day(asset.rentTill)} /></>}
            </div>
            {category && <div className="tw:rounded-md tw:border tw:border-border tw:p-2.5"><div className="tw:mb-1.5 tw:text-entry tw:font-bold">{category.name} details</div><DetailList fields={category.fields} values={asset.details} /></div>}
            {asset.description && <p className="tw:m-0 tw:text-entry tw:text-muted-foreground">{asset.description}</p>}
          </div>
        )}
        {tab === 'photos' && <Photos asset={asset} onChanged={changed} />}
        {tab === 'documents' && <Documents asset={asset} onChanged={changed} />}
        {tab === 'contracts' && <DataTable columns={CONTRACT_COLUMNS} rows={card.contracts} emptyText="No AMC / insurance / contract covers this asset (add one on the Contracts tab)" className="tw:text-entry" />}
        {tab === 'service' && <ServiceLog asset={asset} services={card.services} onChanged={changed} />}
        {tab === 'repairs' && <DataTable columns={REPAIR_COLUMNS} rows={card.repairs} emptyText="Never sent for repair" className="tw:text-entry" />}
        {tab === 'tickets' && <AssetTickets assetId={asset.id} />}
        {tab === 'history' && <DataTable columns={HISTORY_COLUMNS} rows={card.history} emptyText="No history" className="tw:text-entry" />}
      </div>
    </Modal>
  );
}
