// The item form, the low stock mail settings, receiving a PO line into consumable stock and moving assets into it.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Send } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, Checkbox, Field, Input, Modal, SelectBox } from '@/components/ui';
import { BranchInput } from '../PurchaseParts/AssetMoreDialogs';
import { consumableApi } from './consumableApi';

const UNITS = ['PCS', 'BOX', 'PKT', 'RIM', 'KG', 'LTR', 'BOTTLE', 'ROLL', 'SET', 'DOZEN'];
const numberOnly = (value) => value.replace(/[^\d.]/g, '');

/** A consumable item: name, unit, category, the minimum level for the low stock alert, active. */
export function ItemDialog({ item, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', unit: 'PCS', category: '', minLevel: '', isActive: true, ...(item || {}) });
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => {
    setSaving(true);
    try {
      await consumableApi.saveItem({ ...form, minLevel: form.minLevel === '' ? 0 : form.minLevel });
      toast.success(`${String(form.name).toUpperCase()} saved`);
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
      setSaving(false);
    }
  };
  return (
    <Modal open title={item ? `Edit ${item.name}` : 'New Consumable Item'} width={420} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save'}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <Field label="Item Name" layout="col">
          <Input data-allow-text="" placeholder="A4 PAPER RIM, HP 88A TONER ..." value={form.name} onChange={(event) => set('name')(event.target.value.toUpperCase())} />
        </Field>
        <div className="tw:grid tw:grid-cols-2 tw:gap-3">
          <Field label="Unit" layout="col">
            <SelectBox options={UNITS.includes(form.unit) ? UNITS : [form.unit, ...UNITS]} value={form.unit} onValueChange={set('unit')} />
          </Field>
          <Field label="Minimum Level" layout="col">
            <Input inputMode="decimal" placeholder="0 = no alert" value={String(form.minLevel ?? '')} onChange={(event) => set('minLevel')(numberOnly(event.target.value))} />
          </Field>
        </div>
        <Field label="Category (optional)" layout="col">
          <Input data-allow-text="" placeholder="Stationery, Printer, Pantry, Cleaning ..." value={form.category || ''} onChange={(event) => set('category')(event.target.value)} />
        </Field>
        <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-entry">
          <Checkbox checked={form.isActive !== false} onCheckedChange={(checked) => set('isActive')(checked === true)} /> Active
        </label>
      </div>
    </Modal>
  );
}

/** Who gets the morning low stock mail, on or off, and Send Now. */
export function LowStockMailDialog({ onClose }) {
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    consumableApi.lowStockMail().then(setForm).catch((error) => { toast.error(errorMessage(error) || 'Could not load'); onClose(); });
  }, []);
  const run = async (work) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
    }
    setBusy(false);
  };
  const save = () => run(async () => { await consumableApi.saveLowStockMail(form); toast.success('Low stock mail settings saved'); onClose(); });
  const sendNow = () => run(async () => {
    await consumableApi.saveLowStockMail(form);
    const reply = await consumableApi.sendLowStockMailNow();
    toast.success(reply.sent ? `Mail sent for ${reply.sent} item(s) to ${reply.to}` : 'No item is low right now');
  });
  return (
    <Modal open title="Low Stock Mail" width={420} onClose={onClose}
      footer={(
        <div className="tw:flex tw:w-full tw:gap-2">
          <Button className="tw:flex-1" disabled={!form || busy} onClick={sendNow}><Send className="tw:text-primary" /> Send Now</Button>
          <Button variant="default" className="tw:flex-1" disabled={!form || busy} onClick={save}>Save</Button>
        </div>
      )}>
      {!form ? <p className="tw:p-4 tw:text-center tw:text-muted-foreground">Loading...</p> : (
        <div className="tw:flex tw:flex-col tw:gap-3">
          <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-entry">
            <Checkbox checked={form.enabled} onCheckedChange={(checked) => setForm((current) => ({ ...current, enabled: checked === true }))} />
            Send the low stock list every morning (9:25)
          </label>
          <Field label="Send To (emails, comma separated)" layout="col">
            <Input data-allow-text="" placeholder="admin@committedcargo.com" value={form.to} onChange={(event) => setForm((current) => ({ ...current, to: event.target.value }))} />
          </Field>
          <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
            Lists every item at or under its Minimum Level at any branch. Mail goes out through Settings &gt; Email.
          </p>
        </div>
      )}
    </Modal>
  );
}

/** A PO line taken into consumable stock: an existing item or a new one (named as on the PO), the branch, the qty. */
export function ReceiveToStockDialog({ row, onClose, onSaved }) {
  const { item: poItem, po } = row;
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ itemId: '', newItemName: String(poItem.itemName || '').toUpperCase(), unit: 'PCS', branch: po.branch || '', qty: String(poItem.quantity || '') });
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  useEffect(() => {
    consumableApi.items().then((list) => {
      setItems(list.filter((item) => item.isActive));
      const same = list.find((item) => item.name === String(poItem.itemName || '').trim().toUpperCase());
      if (same) setForm((current) => ({ ...current, itemId: String(same.id) }));
    }).catch(() => {});
  }, []);
  const save = async () => {
    setSaving(true);
    try {
      const reply = await consumableApi.receivePoLine(poItem.id, form);
      toast.success(`${reply.qty} ${reply.item} added to stock (${reply.refNo})`);
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not receive');
      setSaving(false);
    }
  };
  const options = [{ value: '', label: '+ New item (name below)' }, ...items.map((item) => ({ value: String(item.id), label: `${item.name} (${item.unit})` }))];
  return (
    <Modal open title={`Receive to Stock - ${po.poNumber}`} width={440} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Add to Consumable Stock'}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
          {poItem.itemName}: {poItem.quantity} at Rs {poItem.unitPrice} each. It goes into consumable stock as a count, not as separate assets.
        </p>
        <Field label="Consumable Item" layout="col"><SelectBox options={options} value={form.itemId} onValueChange={(value) => set('itemId')(value || '')} /></Field>
        {!form.itemId && (
          <div className="tw:grid tw:grid-cols-[1fr_110px] tw:gap-3">
            <Field label="New Item Name" layout="col">
              <Input data-allow-text="" value={form.newItemName} onChange={(event) => set('newItemName')(event.target.value.toUpperCase())} />
            </Field>
            <Field label="Unit" layout="col"><SelectBox options={UNITS} value={form.unit} onValueChange={set('unit')} /></Field>
          </div>
        )}
        <div className="tw:grid tw:grid-cols-2 tw:gap-3">
          <Field label="Branch" layout="col"><BranchInput value={form.branch} onValueChange={set('branch')} /></Field>
          <Field label="Quantity" layout="col">
            <Input inputMode="decimal" value={form.qty} onChange={(event) => set('qty')(numberOnly(event.target.value))} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

// Asset Directory > Move to Consumables: units of a consumable taken in as separate assets by mistake become a count
// in consumable stock, and their asset records are removed. The server says no for an asset that was ever used, and
// for part of a PO line.
export function MoveToStockDialog({ assets, onClose, onSaved }) {
  const firstName = String(assets[0]?.assetName || '').trim().toUpperCase();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ itemId: '', newItemName: firstName, unit: 'PCS' });
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  useEffect(() => {
    consumableApi.items().then((list) => {
      setItems(list.filter((item) => item.isActive));
      const same = list.find((item) => item.name === firstName);
      if (same) setForm((current) => ({ ...current, itemId: String(same.id) }));
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const names = [...new Set(assets.map((asset) => String(asset.assetName || '').trim().toUpperCase()))];
  const units = assets.reduce((sum, asset) => sum + Math.max(1, Math.round(Number(asset.quantity) || 1)), 0);
  const save = async () => {
    setSaving(true);
    try {
      const reply = await consumableApi.moveAssetsToStock({ ...form, ids: assets.map((asset) => asset.id) });
      toast.success(`${reply.qty} ${reply.unit} of ${reply.item} are in consumable stock now (${reply.refNo}); ${reply.removed} asset record(s) removed`, { duration: 8000 });
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not move the assets', { duration: 12000 });
      setSaving(false);
    }
  };
  const options = [{ value: '', label: '+ New item (name below)' }, ...items.map((item) => ({ value: String(item.id), label: `${item.name} (${item.unit})` }))];
  return (
    <Modal open title="Move to Consumables" width={460} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Moving...' : `Move ${units} unit(s) to Consumable Stock`}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
          {assets.length} asset record(s) - {names.slice(0, 2).join(', ')}{names.length > 2 ? ` and ${names.length - 2} more` : ''} - become a count in consumable stock,
          at their own rate and branch. The asset records and their tags are removed for good. Only assets still In Stock and never used can go, and a PO line goes as a whole.
        </p>
        {names.length > 1 && <p className="tw:m-0 tw:text-[11px] tw:font-semibold tw:text-warning">The ticked assets have {names.length} different names: all of them go into the ONE item chosen here.</p>}
        <Field label="Consumable Item" layout="col"><SelectBox options={options} value={form.itemId} onValueChange={(value) => set('itemId')(value || '')} /></Field>
        {!form.itemId && (
          <div className="tw:grid tw:grid-cols-[1fr_110px] tw:gap-3">
            <Field label="New Item Name" layout="col">
              <Input data-allow-text="" value={form.newItemName} onChange={(event) => set('newItemName')(event.target.value.toUpperCase())} />
            </Field>
            <Field label="Unit" layout="col"><SelectBox options={UNITS} value={form.unit} onValueChange={set('unit')} /></Field>
          </div>
        )}
      </div>
    </Modal>
  );
}
