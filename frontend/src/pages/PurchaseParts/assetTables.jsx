import { FileText, FolderOpen, Image as ImageIcon, PackageOpen, Plus, Trash2, Undo2, UserPlus, Wrench } from 'lucide-react';
import { Button, DataTable } from '@/components/ui';
import StatusBadge from './StatusBadge';
import { inwardDayOf } from './assetStock';
import { keyDetailText } from './DetailFields';
import { rupees, ukDate, vendorName } from './purchaseFormat';

const LINK = 'tw:font-bold tw:text-primary tw:underline';
const PO_MARK = 'PO:';

const ASSET_STATUS_TONES = {
  IN_STOCK: { variant: 'info', label: 'IN STOCK' },
  ASSIGNED: { variant: 'success', label: 'ASSIGNED' },
};
const statusFallback = (status) => ({ variant: 'danger', label: String(status).replace('_', ' ') });

export function AssetInwardTable({ rows, onReceive, onReceiveStock }) {
  const columns = [
    { key: 'srNo', header: 'Sr. No.', width: 60, cell: (row, index) => index + 1 },
    { key: 'poNumber', header: 'PO Number', cell: ({ po }) => <a href={`/po-view/${po.id}`} target="_blank" rel="noreferrer" className={LINK}>{po.poNumber}</a> },
    {
      key: 'vendor', header: 'Vendor',
      cell: ({ po }) => <>{vendorName(po)}<div className="tw:text-[11px] tw:text-muted-foreground">{po.branch}</div></>,
    },
    { key: 'itemName', header: 'Item Name', cell: ({ item }) => <b>{item.itemName}</b> },
    { key: 'quantity', header: 'Qty', align: 'right', cell: ({ units }) => units },
    { key: 'inStock', header: 'In Stock', align: 'right', cell: ({ inStock }) => inStock },
    { key: 'unitPrice', header: 'Unit Price', cell: ({ item }) => rupees(item.unitPrice) },
    {
      key: 'action', header: 'Action',
      // every unit becomes its own asset (AST-...), so each one can be given to a different person
      // or, for consumables (paper, toner ...), the whole quantity goes into consumable stock as a count
      cell: (row) => (
        <div className="tw:flex tw:flex-nowrap tw:gap-1.5">
          <Button variant="success" size="sm" title="Every unit becomes its own asset with a tag (laptop, printer ...). For paper, labels, toner use Receive to Stock" onClick={() => onReceive(row)}>
            <Plus /> {row.inStock ? `Receive remaining ${row.toReceive} as Assets` : `Receive ${row.toReceive} as Asset${row.toReceive === 1 ? '' : 's'}`}
          </Button>
          {onReceiveStock && !row.inStock && !row.item.isReceived && (
            <Button size="sm" title="Consumables: the whole quantity goes into consumable stock as a count" onClick={() => onReceiveStock(row)}><PackageOpen className="tw:text-primary" /> Receive to Stock</Button>
          )}
        </div>
      ),
    },
  ];
  return <DataTable columns={columns} rows={rows} rowKey={(row) => row.item.id} emptyText="No approved POs pending inward." className="tw:text-entry" />;
}

function AssetDescription({ asset }) {
  const fromPo = asset.description && asset.description.includes('Received via PO:') && asset.sourcePurchaseId;
  if (!fromPo) return asset.description || 'No description';
  const [before, poNumber] = asset.description.split(PO_MARK);
  return (
    <span>
      {before} {PO_MARK}
      <a href={`/po-view/${asset.sourcePurchaseId}`} target="_blank" rel="noreferrer" className={`tw:ml-1 ${LINK}`}>{poNumber}</a>
    </span>
  );
}

function AssetStatus({ asset }) {
  return (
    <div className="tw:flex tw:flex-col tw:gap-1">
      <StatusBadge status={asset.status} tones={ASSET_STATUS_TONES} fallback={statusFallback(asset.status)} className="tw:rounded-sm" />
      {asset.underRepair && asset.repair && (
        <div className="tw:text-[11px] tw:text-warning">
          <b>UNDER REPAIR</b><br />{asset.repair.vendorName || '-'}<br />
          <span className="tw:text-muted-foreground">since {ukDate(asset.repair.sentDate)}</span>
        </div>
      )}
      {asset.status === 'ASSIGNED' && (
        <div className="tw:text-[11px] tw:text-success">
          <b>Assigned To:</b><br />{asset.assignedTo || '-'}{asset.assignedDepartment ? <><br />({asset.assignedDepartment})</> : null}
          {asset.assignedDate && <><br /><span className="tw:text-muted-foreground">on {ukDate(asset.assignedDate)}</span></>}
        </div>
      )}
      {asset.status === 'DISCARDED' && (
        <div className="tw:text-[11px] tw:text-destructive">
          <b>Reason:</b><br />{asset.discardReason}
          {asset.discardPhotoUrl && <div className="tw:mt-1"><a href={asset.discardPhotoUrl} target="_blank" rel="noreferrer" className="tw:text-primary">View Discard Record</a></div>}
        </div>
      )}
    </div>
  );
}

function AssetPhoto({ asset }) {
  if (asset.photoUrl) return <img src={asset.photoUrl} alt={asset.assetName} className="tw:size-[50px] tw:rounded-sm tw:border tw:border-border tw:object-cover" />;
  return (
    <div className="tw:flex tw:size-[50px] tw:flex-col tw:items-center tw:justify-center tw:rounded-sm tw:bg-muted tw:text-muted-foreground">
      <ImageIcon className="tw:size-4" />
      <span className="tw:mt-0.5 tw:text-[8px]">N/A</span>
    </div>
  );
}

const assetActions = (asset) => [
  // Open: the asset card with details, photos, documents, AMC / insurance, service log and history
  { dialog: 'open', label: 'Open', icon: FolderOpen, variant: 'default' },
  { dialog: 'bill', label: 'Upload Bill', icon: FileText, variant: 'secondary' },
  asset.status !== 'DISCARDED' && !asset.underRepair && { dialog: 'assign', label: asset.status === 'ASSIGNED' ? 'Transfer' : 'Assign', icon: UserPlus, variant: 'success' },
  asset.status !== 'DISCARDED' && !asset.underRepair && { dialog: 'repair', label: 'Repair', icon: Wrench, variant: 'secondary' },
  asset.status === 'ASSIGNED' && { dialog: 'return', label: 'Return', icon: Undo2, variant: 'warning' },
  asset.status !== 'DISCARDED' && { dialog: 'discard', label: 'Discard', icon: Trash2, variant: 'destructive' },
].filter(Boolean);

export function AssetDirectoryTable({ assets, onOpenDialog, selection }) {
  const columns = [
    { key: 'srNo', header: 'Sr. No.', width: 60, cell: (asset, index) => index + 1 },
    {
      key: 'asset', header: 'Asset Details',
      cell: (asset) => (
        <>
          <div className="tw:text-[11px] tw:font-bold tw:text-primary">{asset.assetTag || 'NO TAG'}</div>
          <b className="tw:text-sm">{asset.assetName}</b>
          {inwardDayOf(asset) && <div className="tw:text-[11px] tw:text-muted-foreground">Inward {ukDate(inwardDayOf(asset))}</div>}
          {asset.branch && <div className="tw:text-[11px] tw:text-muted-foreground">Branch: {asset.branch}{asset.location ? ` · ${asset.location}` : ''}</div>}
          {(asset.brand || asset.model || asset.serialNo) && (
            <div className="tw:text-[11px] tw:text-muted-foreground">{[asset.brand, asset.model, asset.serialNo && `S/N ${asset.serialNo}`].filter(Boolean).join(' · ')}</div>
          )}
          {keyDetailText(asset) && <div className="tw:text-[11px] tw:font-semibold">{keyDetailText(asset)}</div>}
          {asset.quantity > 1 && <div className="tw:text-[11px] tw:font-semibold">Qty {asset.quantity}</div>}
        </>
      ),
    },
    {
      key: 'description', header: 'Description & Value', className: 'tw:whitespace-normal',
      cell: (asset) => (
        <>
          <div className="tw:text-muted-foreground"><AssetDescription asset={asset} /></div>
          <div className="tw:mt-1"><b>Value:</b> ₹{asset.purchaseValue || '0'}</div>
          {asset.billUrl && <div className="tw:mt-1"><a href={asset.billUrl} target="_blank" rel="noreferrer" className="tw:text-[11px] tw:text-primary">View Bill/Warranty</a></div>}
          {asset.warrantyExpiryDate && <div className="tw:text-[11px] tw:text-muted-foreground">Warranty till {ukDate(asset.warrantyExpiryDate)}</div>}
        </>
      ),
    },
    { key: 'status', header: 'Status / Assignment', cell: (asset) => <AssetStatus asset={asset} /> },
    { key: 'photo', header: 'Photo', cell: (asset) => <AssetPhoto asset={asset} /> },
    {
      key: 'action', header: 'Action',
      cell: (asset) => (
        <div className="tw:flex tw:flex-nowrap tw:gap-1.5">
          {assetActions(asset).map(({ dialog, label, icon: Icon, variant }) => (
            <Button key={dialog} size="sm" variant={variant} onClick={() => onOpenDialog(dialog, asset)}><Icon /> {label}</Button>
          ))}
        </div>
      ),
    },
  ];
  return <DataTable columns={columns} rows={assets} selection={selection} emptyText="No assets found matching the search criteria." className="tw:text-entry" />;
}
