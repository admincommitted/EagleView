import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/services/axiosInstance';
import { Button, Checkbox, ComboInput, DataTable, DateInput, Field, Input, Modal, SearchSelect, Textarea } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import FilePicker from './FilePicker';
import { ACTION_TEXT, poNumberOf, samePoAssets } from './assetStock';
import { printHandoverSlip } from './assetPrint';
import { MoveToStockDialog, ReceiveToStockDialog } from '../ConsumableParts/ConsumableDialogs';
import { BranchInput, ImportDialog, MoveBranchDialog, RepairBackDialog, RepairDialog, WarrantyMailDialog } from './AssetMoreDialogs';
import { ukDate } from './purchaseFormat';

const DIALOG_WIDTH = 350;
const ASSIGN_WIDTH = 440;

const UPLOADS = {
  photo: { title: 'Upload Asset Photo', accept: 'image/*', fileField: 'photo', okLabel: 'Upload', failText: 'Photo upload failed' },
  bill: { title: 'Upload Bill / Warranty', accept: 'image/*,application/pdf', fileField: 'bill', okLabel: 'Upload Bill', failText: 'Bill upload failed' },
};

export const HISTORY_COLUMNS = [
  { key: 'actionDate', header: 'Date', cell: (entry) => (entry.actionDate ? ukDate(entry.actionDate) : '') },
  { key: 'action', header: 'Action', cell: (entry) => <b>{ACTION_TEXT[entry.action] || entry.action}</b> },
  { key: 'assignedTo', header: 'Employee' },
  { key: 'department', header: 'Department' },
  { key: 'branch', header: 'Branch' },
  { key: 'remarks', header: 'Remarks', className: 'tw:whitespace-normal' },
  { key: 'doneBy', header: 'Done By' },
];

const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const tagsOf = (assets) => assets.map((asset) => asset.assetTag || asset.id).join(', ');

function DialogButton({ variant, label, onClick, disabled }) {
  return <Button variant={variant} className="tw:w-full" disabled={disabled} onClick={onClick}>{label}</Button>;
}

// the other asset ids go before the file, so the server has them when the file arrives
const fileForm = (fieldName, file, otherIds = [], fields = {}) => {
  const formData = new FormData();
  if (otherIds.length) formData.append('assetIds', otherIds.join(','));
  Object.entries(fields).filter(([, value]) => value).forEach(([key, value]) => formData.append(key, value));
  formData.append(fieldName, file);
  return formData;
};

/**
 * Photo or bill upload. A bill can go on several assets with one file: the ticked ones, or (from one row)
 * every unit of the same PO, which is ticked by default since one bill usually covers the whole PO.
 */
function UploadDialog({ kind, assets, allAssets, onClose, onSaved }) {
  const upload = UPLOADS[kind];
  const [file, setFile] = useState(null);
  const [wholePo, setWholePo] = useState(true);
  const [warranty, setWarranty] = useState('');
  const isBill = kind === 'bill';
  const poAssets = isBill && assets.length === 1 ? samePoAssets(assets[0], allAssets) : [];
  const offerPo = poAssets.length > 1;
  const targets = offerPo && wholePo ? poAssets : assets;
  const hadBill = isBill ? targets.filter((asset) => asset.billUrl).length : 0;
  const send = async () => {
    const [first, ...others] = targets;
    try {
      const extra = isBill ? { warrantyExpiryDate: warranty } : {};
      await purchaseApi.sendAssetForm(first.id, kind, fileForm(upload.fileField, file, isBill ? others.map((asset) => asset.id) : [], extra));
      if (targets.length > 1) toast.success(`Bill put on ${targets.length} assets`);
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || upload.failText);
    }
  };
  return (
    <Modal open title={upload.title} width={DIALOG_WIDTH} onClose={onClose}
      footer={<DialogButton variant="default" label={upload.okLabel} disabled={!file} onClick={send} />}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        {isBill && !offerPo && assets.length > 1 && <p className="tw:m-0 tw:text-[11px]">For {assets.length} assets: {tagsOf(assets)}</p>}
        <FilePicker accept={upload.accept} file={file} onFile={setFile} />
        {isBill && (
          <Field label="Warranty Till (optional)" layout="col">
            <DateInput value={warranty} onValueChange={setWarranty} />
          </Field>
        )}
        {offerPo && (
          <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-[11px]">
            <Checkbox checked={wholePo} onCheckedChange={(checked) => setWholePo(checked === true)} />
            Apply to all {poAssets.length} assets of {poNumberOf(assets[0]) || 'this PO'}
          </label>
        )}
        {hadBill > 0 && (
          <p className="tw:m-0 tw:text-[11px] tw:text-warning">
            {targets.length > 1 ? `${hadBill} of these already have a bill; it will be replaced.` : 'This asset already has a bill; it will be replaced.'}
          </p>
        )}
      </div>
    </Modal>
  );
}

// the Department master's names for the Department box (a name can still be typed)
function useDepartmentNames() {
  const [names, setNames] = useState([]);
  useEffect(() => {
    let live = true;
    purchaseApi.departments()
      .then((reply) => {
        const list = Array.isArray(reply) ? reply : (reply && reply.data) || [];
        if (live) setNames(list.filter((row) => row.isactive !== false).map((row) => ({ name: row.name })));
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return names;
}

/**
 * Gives one or several assets to an employee of a department, on a date. The employee is chosen from the users of
 * EagleView, never typed: the asset is then in that user's name and he sees it under Help Desk > My Assets.
 */
function AssignDialog({ assets, onClose, onSaved }) {
  const departments = useDepartmentNames();
  const single = assets.length === 1 ? assets[0] : null;
  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState({
    assignedUserId: (single && single.assignedUserId) ? String(single.assignedUserId) : '', assignedTo: (single && single.assignedUserId && single.assignedTo) || '',
    department: (single && single.assignedDepartment) || '', date: todayIso(), remarks: '',
    branch: (single && single.branch) || '',
  });
  useEffect(() => {
    purchaseApi.assetEmployees().then(setEmployees).catch((error) => toast.error(errorMessage(error) || 'Could not load the user list'));
  }, []);
  // an asset given out before names came from the user list still shows the name that was typed
  const typedBefore = single && !single.assignedUserId && single.assignedTo ? single.assignedTo : '';
  // choosing a user takes his name, and his department when the box is empty
  const pickEmployee = (userId) => {
    const user = employees.find((one) => String(one.id) === String(userId));
    setForm((current) => ({ ...current, assignedUserId: user ? String(user.id) : '', assignedTo: user ? user.name : '', department: current.department || (user ? user.department : '') }));
  };
  const [saving, setSaving] = useState(false);
  const [printSlip, setPrintSlip] = useState(true);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const assign = async () => {
    if (!form.assignedUserId && !form.department.trim()) { toast.error('Choose the employee or enter the department'); return; }
    setSaving(true);
    try {
      const reply = await purchaseApi.assignAssets({ ids: assets.map((asset) => asset.id), ...form });
      toast.success(`${reply.updated} asset(s) assigned to ${form.assignedTo || form.department}`);
      if (printSlip) printHandoverSlip({ assets, assignedTo: form.assignedTo, department: form.department, date: form.date });
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Failed to assign');
      setSaving(false);
    }
  };
  return (
    <Modal open title={single ? `Assign ${single.assetTag || ''} - ${single.assetName}` : `Assign ${assets.length} assets`} width={ASSIGN_WIDTH} onClose={onClose}
      footer={<DialogButton variant="default" label={saving ? 'Saving...' : 'Confirm Assignment'} disabled={saving} onClick={assign} />}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        {!single && <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">{tagsOf(assets)}</p>}
        <Field label="Employee (from the user list)" layout="col" hint="Only users of EagleView can be chosen. For someone without a login, leave it empty and enter the department">
          <SearchSelect placeholder="Search the employee..." emptyText="No such user - add him in User Management first"
            options={employees.map((user) => ({ value: String(user.id), label: user.name, hint: [user.department, user.seatNo && `Seat ${user.seatNo}`].filter(Boolean).join(' - ') }))}
            value={form.assignedUserId} onValueChange={pickEmployee} />
        </Field>
        {typedBefore && !form.assignedUserId && (
          <p className="tw:m-0 tw:text-[11px] tw:normal-case tw:text-warning">Now with &quot;{typedBefore}&quot; (a name typed earlier). Choose the user to put it in his name.</p>
        )}
        <Field label="Department" layout="col">
          <ComboInput placeholder="Pick or type the department" options={departments} getValue={(row) => row.name} getLabel={(row) => row.name}
            value={form.department} onValueChange={set('department')} />
        </Field>
        <Field label="Branch (optional)" layout="col"><BranchInput value={form.branch} onValueChange={set('branch')} placeholder="Leave empty to keep the branch" /></Field>
        <Field label="Date" layout="col"><DateInput value={form.date} onValueChange={set('date')} /></Field>
        <Field label="Remarks (optional)" layout="col">
          <Textarea rows={2} data-allow-text="" value={form.remarks} onChange={(event) => set('remarks')(event.target.value)} />
        </Field>
        <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-[11px]">
          <Checkbox checked={printSlip} onCheckedChange={(checked) => setPrintSlip(checked === true)} />
          Print the handover slip for the employee to sign
        </label>
      </div>
    </Modal>
  );
}

/** Takes one or several assigned assets back into stock. */
function ReturnDialog({ assets, onClose, onSaved }) {
  const given = assets.filter((asset) => asset.status === 'ASSIGNED');
  const [form, setForm] = useState({ date: todayIso(), remarks: '' });
  const send = async () => {
    try {
      const reply = await purchaseApi.returnAssets({ ids: given.map((asset) => asset.id), ...form });
      toast.success(`${reply.updated} asset(s) back in stock`);
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Failed to take back');
    }
  };
  return (
    <Modal open title="Return to Stock" width={ASSIGN_WIDTH} onClose={onClose}
      footer={<DialogButton variant="default" label="Return to Stock" disabled={!given.length} onClick={send} />}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <p className="tw:m-0 tw:text-entry">
          {given.length ? `${given.length} asset(s): ${tagsOf(given)}` : 'None of the chosen assets is assigned to anyone.'}
        </p>
        <Field label="Date" layout="col"><DateInput value={form.date} onValueChange={(date) => setForm((current) => ({ ...current, date }))} /></Field>
        <Field label="Remarks (optional)" layout="col">
          <Textarea rows={2} data-allow-text="" value={form.remarks} onChange={(event) => setForm((current) => ({ ...current, remarks: event.target.value }))} />
        </Field>
      </div>
    </Modal>
  );
}

function DiscardDialog({ asset, onClose, onSaved }) {
  const [reason, setReason] = useState('');
  const [photo, setPhoto] = useState(null);
  const discard = async () => {
    if (!reason) { toast.error('Reason is required'); return; }
    try {
      const formData = new FormData();
      formData.append('reason', reason);
      if (photo) formData.append('photo', photo);
      await purchaseApi.sendAssetForm(asset.id, 'discard', formData);
      onSaved();
    } catch {
      toast.error('Failed to discard');
    }
  };
  return (
    <Modal open title="Discard / Scrap Asset" width={DIALOG_WIDTH} onClose={onClose}
      footer={<DialogButton variant="destructive" label="Discard Asset" onClick={discard} />}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <Field label="Reason for Discarding" required layout="col" labelClassName="tw:text-destructive">
          <Textarea required rows={4} data-allow-text="" placeholder="Damaged beyond repair, sold, etc." value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        <Field label="Attach Photo for Record (Optional)" layout="col">
          <FilePicker accept="image/*,application/pdf" file={photo} onFile={setPhoto} />
        </Field>
      </div>
    </Modal>
  );
}

/** Everything that happened to one asset, newest first. */
function HistoryDialog({ asset, onClose }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let live = true;
    purchaseApi.assetHistory({ assetId: asset.id })
      .then((list) => { if (live) setRows(Array.isArray(list) ? list : []); })
      .catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, [asset.id]);
  return (
    <Modal open title={`History - ${asset.assetTag || ''} ${asset.assetName}`} width={760} onClose={onClose}>
      {rows === null && <p className="tw:p-5 tw:text-center tw:text-muted-foreground">Loading...</p>}
      {rows && rows.length === 0 && <p className="tw:p-5 tw:text-center tw:text-muted-foreground">No history kept for this asset yet.</p>}
      {rows && rows.length > 0 && <DataTable columns={HISTORY_COLUMNS} rows={rows} className="tw:text-entry" />}
    </Modal>
  );
}

/**
 * dialog: { kind: 'photo' | 'bill' | 'assign' | 'return' | 'discard' | 'history' | 'repair' | 'move', asset } or { kind, assets } for
 * several; { kind: 'repairBack', repair }; { kind: 'import' } and { kind: 'warrantyMail' } need nothing more.
 */
export default function AssetDialog({ dialog, allAssets = [], onClose, onSaved }) {
  const { kind, asset } = dialog;
  const assets = dialog.assets || (asset ? [asset] : []);
  if (UPLOADS[kind]) return <UploadDialog kind={kind} assets={assets} allAssets={allAssets} onClose={onClose} onSaved={onSaved} />;
  if (kind === 'assign') return <AssignDialog assets={assets} onClose={onClose} onSaved={onSaved} />;
  if (kind === 'return') return <ReturnDialog assets={assets} onClose={onClose} onSaved={onSaved} />;
  if (kind === 'discard') return <DiscardDialog asset={asset} onClose={onClose} onSaved={onSaved} />;
  if (kind === 'repair') return <RepairDialog assets={assets} onClose={onClose} onSaved={onSaved} />;
  if (kind === 'repairBack') return <RepairBackDialog repair={dialog.repair} onClose={onClose} onSaved={onSaved} />;
  if (kind === 'move') return <MoveBranchDialog assets={assets} onClose={onClose} onSaved={onSaved} />;
  if (kind === 'import') return <ImportDialog onClose={onClose} onSaved={onSaved} />;
  if (kind === 'warrantyMail') return <WarrantyMailDialog onClose={onClose} />;
  if (kind === 'receiveStock') return <ReceiveToStockDialog row={dialog.row} onClose={onClose} onSaved={onSaved} />;
  if (kind === 'toStock') return <MoveToStockDialog assets={assets} onClose={onClose} onSaved={onSaved} />;
  return <HistoryDialog asset={asset} onClose={onClose} />;
}
