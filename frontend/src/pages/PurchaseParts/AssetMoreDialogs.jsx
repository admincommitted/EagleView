// Dialogs for repairs, branch moves, the Excel import of old assets and the warranty alert mail.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, Send } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, Checkbox, ComboInput, DateInput, Field, Input, Modal, SelectBox, Textarea } from '@/components/ui';
import { purchaseApi } from './purchaseApi';
import FilePicker from './FilePicker';
import { downloadImportTemplate, readImportFile } from './assetImport';
import { branchRows, poBranches, ukDate } from './purchaseFormat';

const DIALOG_WIDTH = 440;

const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const tagsOf = (assets) => assets.map((asset) => asset.assetTag || asset.id).join(', ');

function SaveButton({ label, saving, disabled, onClick }) {
  return <Button variant="default" className="tw:w-full" disabled={saving || disabled} onClick={onClick}>{saving ? 'Saving...' : label}</Button>;
}

// runs a save once: shows the server's message on failure and closes the dialog on success
function useSaving(onSaved) {
  const [saving, setSaving] = useState(false);
  const run = async (work, failText) => {
    setSaving(true);
    try {
      await work();
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || failText);
      setSaving(false);
    }
  };
  return [saving, run];
}

/** The branch names of Branch Master (a name can still be typed). */
export function useBranchNames() {
  const [names, setNames] = useState([]);
  useEffect(() => {
    let live = true;
    purchaseApi.companyBranches()
      .then((reply) => { if (live) setNames(poBranches(branchRows(reply)).map((branch) => ({ name: branch.branchName }))); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return names;
}

export function BranchInput({ value, onValueChange, placeholder = 'Pick or type the branch' }) {
  const branches = useBranchNames();
  return <ComboInput placeholder={placeholder} options={branches} getValue={(row) => row.name} getLabel={(row) => row.name} value={value} onValueChange={onValueChange} />;
}

/** Sends one or several assets to a repair vendor. */
export function RepairDialog({ assets, onClose, onSaved }) {
  const [form, setForm] = useState({ vendorName: '', problem: '', date: todayIso(), expectedDate: '', remarks: '' });
  const [saving, run] = useSaving(onSaved);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const send = () => {
    if (!form.vendorName.trim() || !form.problem.trim()) { toast.error('Enter the vendor and the problem'); return; }
    run(async () => {
      const reply = await purchaseApi.sendAssetsForRepair({ ids: assets.map((asset) => asset.id), ...form });
      toast.success(`${reply.updated} asset(s) sent for repair`);
    }, 'Could not send for repair');
  };
  return (
    <Modal open title={assets.length === 1 ? `Send for Repair - ${assets[0].assetTag || ''} ${assets[0].assetName}` : `Send ${assets.length} assets for repair`}
      width={DIALOG_WIDTH} onClose={onClose} footer={<SaveButton label="Send for Repair" saving={saving} onClick={send} />}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        {assets.length > 1 && <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">{tagsOf(assets)}</p>}
        <Field label="Repair Vendor" layout="col">
          <Input data-allow-text="" placeholder="Service centre or shop" value={form.vendorName} onChange={(event) => set('vendorName')(event.target.value)} />
        </Field>
        <Field label="Problem" layout="col">
          <Input data-allow-text="" placeholder="What is wrong" value={form.problem} onChange={(event) => set('problem')(event.target.value)} />
        </Field>
        <div className="tw:grid tw:grid-cols-2 tw:gap-3">
          <Field label="Sent On" layout="col"><DateInput value={form.date} onValueChange={set('date')} /></Field>
          <Field label="Expected Back (optional)" layout="col"><DateInput value={form.expectedDate} onValueChange={set('expectedDate')} /></Field>
        </div>
        <Field label="Remarks (optional)" layout="col">
          <Textarea rows={2} data-allow-text="" value={form.remarks} onChange={(event) => set('remarks')(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** An asset back from repair: the day, the cost and remarks. */
export function RepairBackDialog({ repair, onClose, onSaved }) {
  const [form, setForm] = useState({ date: todayIso(), cost: '', remarks: '' });
  const [saving, run] = useSaving(onSaved);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const close = () => run(async () => {
    await purchaseApi.closeAssetRepair(repair.id, form);
    toast.success(`${repair.assetTag || 'Asset'} is back from repair`);
  }, 'Could not save');
  return (
    <Modal open title={`Back from Repair - ${repair.assetTag || ''} ${repair.assetName || ''}`} width={DIALOG_WIDTH} onClose={onClose}
      footer={<SaveButton label="Save" saving={saving} onClick={close} />}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
          Sent to {repair.vendorName || '-'} on {repair.sentDate ? ukDate(repair.sentDate) : '-'} for: {repair.problem || '-'}
        </p>
        <div className="tw:grid tw:grid-cols-2 tw:gap-3">
          <Field label="Back On" layout="col"><DateInput value={form.date} onValueChange={set('date')} /></Field>
          <Field label="Repair Cost (Rs)" layout="col">
            <Input inputMode="decimal" placeholder="0.00" value={form.cost} onChange={(event) => set('cost')(event.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
        </div>
        <Field label="Remarks (optional)" layout="col">
          <Textarea rows={2} data-allow-text="" placeholder="What was done" value={form.remarks} onChange={(event) => set('remarks')(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** Moves the ticked assets to another branch; whoever holds them keeps them. */
export function MoveBranchDialog({ assets, onClose, onSaved }) {
  const [form, setForm] = useState({ branch: '', date: todayIso(), remarks: '' });
  const [saving, run] = useSaving(onSaved);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const move = () => {
    if (!form.branch.trim()) { toast.error('Pick the branch'); return; }
    run(async () => {
      const reply = await purchaseApi.moveAssetsToBranch({ ids: assets.map((asset) => asset.id), ...form });
      toast.success(reply.updated ? `${reply.updated} asset(s) moved to ${form.branch}` : `Already at ${form.branch}`);
    }, 'Could not move');
  };
  return (
    <Modal open title={`Move ${assets.length} asset(s) to another branch`} width={DIALOG_WIDTH} onClose={onClose}
      footer={<SaveButton label="Move" saving={saving} onClick={move} />}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">{tagsOf(assets)}</p>
        <Field label="To Branch" layout="col"><BranchInput value={form.branch} onValueChange={set('branch')} /></Field>
        <Field label="Date" layout="col"><DateInput value={form.date} onValueChange={set('date')} /></Field>
        <Field label="Remarks (optional)" layout="col">
          <Textarea rows={2} data-allow-text="" value={form.remarks} onChange={(event) => set('remarks')(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** Old assets from the Excel template: read, checked by the server, saved all together or not at all. */
export function ImportDialog({ onClose, onSaved }) {
  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryId] = useState('');
  const [file, setFile] = useState(null);
  useEffect(() => { purchaseApi.assetCategories().then((list) => setCategories(list.filter((entry) => entry.isActive))).catch(() => {}); }, []);
  const category = categories.find((entry) => String(entry.id) === String(categoryId));
  const [sheet, setSheet] = useState(null);
  const [problems, setProblems] = useState([]);
  const [saving, setSaving] = useState(false);
  const pick = async (picked, forCategory = category) => {
    setFile(picked);
    setSheet(null);
    setProblems([]);
    if (!picked) return;
    try {
      setSheet(await readImportFile(picked, forCategory));
    } catch (error) {
      toast.error(error.message || 'Could not read the file');
    }
  };
  const save = async () => {
    setSaving(true);
    try {
      const reply = await purchaseApi.importAssets(sheet.rows, category ? category.id : undefined);
      toast.success(`${reply.created} asset(s) imported`);
      onSaved();
    } catch (error) {
      const body = error && error.response && error.response.data;
      setProblems((body && body.problems) || [errorMessage(error) || 'Import failed']);
      setSaving(false);
    }
  };
  const count = sheet && category ? sheet.rows.length : 0;
  return (
    <Modal open title="Import Old Assets from Excel" width={560} onClose={onClose}
      footer={<SaveButton label={count ? `Import ${count} asset(s)` : 'Import'} saving={saving} disabled={!count} onClick={save} />}>
      <div className="tw:flex tw:flex-col tw:gap-3 tw:text-[11px]">
        <p className="tw:m-0">
          Pick the category first: its template has that category's own columns (RAM, registration no., stamping due ...). One sheet per
          category. Asset Name is needed; leave Asset Code empty to get the next code (LAP-0001 ...). A row with Assigned To or Department
          comes in as assigned. Nothing is saved while any row has a problem.
        </p>
        <Field label="Category" layout="col">
          <SelectBox options={categories.map((entry) => ({ value: String(entry.id), label: `${entry.name} (${entry.code})` }))} value={categoryId}
            onValueChange={(value) => { setCategoryId(value || ''); const next = categories.find((entry) => String(entry.id) === String(value)); if (file) pick(file, next); }} placeholder="Pick the category" />
        </Field>
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
          <Button disabled={!category} onClick={() => downloadImportTemplate(category)}><Download className="tw:text-success" /> Template</Button>
          <FilePicker accept=".xlsx,.xls,.csv" file={file} onFile={pick} buttonLabel="Choose Excel" />
        </div>
        {sheet && <p className="tw:m-0"><b>{count}</b> row(s) read.{sheet.unknown.length ? ` Columns not used: ${sheet.unknown.join(', ')}.` : ''}</p>}
        {problems.length > 0 && (
          <div className="tw:max-h-48 tw:overflow-auto tw:rounded-sm tw:border tw:border-destructive/40 tw:p-2 tw:text-destructive">
            {problems.map((problem) => <div key={problem}>{problem}</div>)}
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Who gets the daily warranty alert mail, how many days ahead, on or off, and a Send Now to try it. */
export function WarrantyMailDialog({ onClose }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    purchaseApi.warrantyMail().then(setForm).catch((error) => { toast.error(errorMessage(error) || 'Could not load'); onClose(); });
  }, []);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setBusy(true);
    try {
      setForm(await purchaseApi.saveWarrantyMail(form));
      toast.success('Warranty mail settings saved');
      onClose();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
    }
    setBusy(false);
  };
  const sendNow = async () => {
    setBusy(true);
    try {
      await purchaseApi.saveWarrantyMail(form);
      const reply = await purchaseApi.sendWarrantyMailNow();
      toast.success(reply.sent ? `Mail sent for ${reply.sent} asset(s) to ${reply.to}` : `No warranty ends within ${form.days} days`);
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not send');
    }
    setBusy(false);
  };
  return (
    <Modal open title="Expiry Alert Mail" width={DIALOG_WIDTH} onClose={onClose}
      footer={(
        <div className="tw:flex tw:w-full tw:gap-2">
          <Button className="tw:flex-1" disabled={!form || busy} onClick={sendNow}><Send className="tw:text-primary" /> Send Now</Button>
          <Button variant="default" className="tw:flex-1" disabled={!form || busy} onClick={save}>Save</Button>
        </div>
      )}>
      {!form ? <p className="tw:p-4 tw:text-center tw:text-muted-foreground">Loading...</p> : (
        <div className="tw:flex tw:flex-col tw:gap-3">
          <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-entry">
            <Checkbox checked={form.enabled} onCheckedChange={(checked) => set('enabled')(checked === true)} />
            Send the expiry alert mail every morning (9:20)
          </label>
          <Field label="Send To (emails, comma separated)" layout="col">
            <Input data-allow-text="" placeholder="it@committedcargo.com, admin@committedcargo.com" value={form.to} onChange={(event) => set('to')(event.target.value)} />
          </Field>
          <Field label="Days Before the Date" layout="col">
            <Input inputMode="numeric" className="tw:w-24" value={String(form.days)} onChange={(event) => set('days')(event.target.value.replace(/\D/g, ''))} />
          </Field>
          <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
            One mail with everything coming due: warranty, AMC, insurance, PUC, fitness, stamping, licences, rent agreements and services.
            Each date is mailed once. Mail goes out through Settings &gt; Email.
          </p>
        </div>
      )}
    </Modal>
  );
}

