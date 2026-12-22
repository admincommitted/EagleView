// One dialog for the four stock slips: Stock In (a bill), Issue (to an employee / department), Transfer (between
// branches) and Physical Count. Several items go on one slip; the stock now at the branch shows on each line.
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, X } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, ComboInput, DateInput, Field, Input, Modal, SelectBox, Textarea } from '@/components/ui';
import { BranchInput } from '../PurchaseParts/AssetMoreDialogs';
import { purchaseApi } from '../PurchaseParts/purchaseApi';
import { rupees } from '../PurchaseParts/purchaseFormat';
import { consumableApi, qtyText, todayIso } from './consumableApi';

const MODES = {
  in: { title: 'Stock In', api: 'stock-in', save: 'Save Stock In', hint: 'Stock bought on a bill (or the opening stock) at a branch.' },
  issue: { title: 'Issue Stock', api: 'issue', save: 'Save Issue', hint: 'Items given to an employee or a department.' },
  transfer: { title: 'Transfer Between Branches', api: 'transfer', save: 'Save Transfer', hint: 'Out at one branch, in at the other.' },
  adjust: { title: 'Physical Count', api: 'adjust', save: 'Save Count', hint: 'Type what you counted; the difference from the books is saved with the reason.' },
};
const blankLine = () => ({ key: Math.random(), itemId: '', qty: '', rate: '', countedQty: '' });
const sameBranch = (one, other) => String(one || '').trim().toUpperCase() === String(other || '').trim().toUpperCase();

// the Department master's names (a name can still be typed)
function useDepartments() {
  const [names, setNames] = useState([]);
  useEffect(() => {
    purchaseApi.departments()
      .then((reply) => setNames(((Array.isArray(reply) ? reply : reply?.data) || []).filter((row) => row.isactive !== false).map((row) => ({ name: row.name }))))
      .catch(() => {});
  }, []);
  return names;
}

function TextBox({ label, value, onChange, placeholder }) {
  return (
    <Field label={label} layout="col">
      <Input data-allow-text="" placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

const numberOnly = (value) => value.replace(/[^\d.]/g, '');

export default function SlipDialog({ mode, items, defaultBranch, onClose, onSaved }) {
  const config = MODES[mode];
  const departments = useDepartments();
  const [form, setForm] = useState({
    branch: defaultBranch || '', fromBranch: defaultBranch || '', toBranch: '', date: todayIso(), vendorName: '', billNo: '', issuedTo: '',
    department: '', purpose: '', remarks: '', reason: '',
  });
  const [lines, setLines] = useState([blankLine()]);
  const [stock, setStock] = useState([]);
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const setLine = (key, field) => (value) => setLines((current) => current.map((line) => (line.key === key ? { ...line, [field]: value } : line)));

  useEffect(() => { consumableApi.stock({}).then(setStock).catch(() => {}); }, []);
  const branch = mode === 'transfer' ? form.fromBranch : form.branch;
  const stockOf = (itemId) => stock.filter((row) => String(row.itemId) === String(itemId) && sameBranch(row.branch, branch)).reduce((sum, row) => sum + row.balance, 0);
  const options = useMemo(() => items.filter((item) => item.isActive).map((item) => ({ value: String(item.id), label: `${item.name} (${item.unit})` })), [items]);
  const itemOf = (itemId) => items.find((item) => String(item.id) === String(itemId));
  const total = lines.reduce((sum, line) => sum + (Number(line.qty) || 0) * (Number(line.rate) || 0), 0);

  const save = async () => {
    const filled = lines.filter((line) => line.itemId);
    if (!filled.length) { toast.error('Pick at least one item'); return; }
    setSaving(true);
    try {
      const reply = await consumableApi.saveSlip(config.api, { ...form, lines: filled });
      toast.success(reply.refNo ? `${config.title} saved: ${reply.refNo}` : 'Nothing to change: the count matches the books');
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
      setSaving(false);
    }
  };

  return (
    <Modal open title={config.title} width={760} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Saving...' : config.save}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">{config.hint}</p>
        <div className="tw:grid tw:grid-cols-2 tw:gap-3 tw:md:grid-cols-3">
          {mode === 'transfer' ? (
            <>
              <Field label="From Branch" layout="col"><BranchInput value={form.fromBranch} onValueChange={set('fromBranch')} /></Field>
              <Field label="To Branch" layout="col"><BranchInput value={form.toBranch} onValueChange={set('toBranch')} /></Field>
            </>
          ) : <Field label="Branch" layout="col"><BranchInput value={form.branch} onValueChange={set('branch')} /></Field>}
          <Field label="Date" layout="col"><DateInput value={form.date} onValueChange={set('date')} /></Field>
          {mode === 'in' && <TextBox label="Vendor" value={form.vendorName} onChange={set('vendorName')} placeholder="Shop / supplier" />}
          {mode === 'in' && <TextBox label="Bill No." value={form.billNo} onChange={set('billNo')} />}
          {mode === 'issue' && <TextBox label="Employee" value={form.issuedTo} onChange={set('issuedTo')} placeholder="Type the employee's name" />}
          {mode === 'issue' && (
            <Field label="Department" layout="col">
              <ComboInput placeholder="Pick or type" options={departments} getValue={(row) => row.name} getLabel={(row) => row.name} value={form.department} onValueChange={set('department')} />
            </Field>
          )}
          {mode === 'issue' && <TextBox label="Purpose (optional)" value={form.purpose} onChange={set('purpose')} />}
          {mode === 'adjust' && <TextBox label="Reason" value={form.reason} onChange={set('reason')} placeholder="Monthly count, damaged, lost ..." />}
        </div>

        <div className="tw:overflow-x-auto tw:rounded-sm tw:border tw:border-border">
          <table className="tw:w-full tw:text-entry">
            <thead className="tw:bg-muted">
              <tr className="tw:text-left">
                <th className="tw:p-1.5">Item</th>
                {mode !== 'in' && <th className="tw:p-1.5 tw:text-right">In Stock</th>}
                {mode === 'adjust' ? <th className="tw:p-1.5">Counted</th> : <th className="tw:p-1.5">Qty</th>}
                {mode === 'in' && <th className="tw:p-1.5">Rate</th>}
                {mode === 'in' && <th className="tw:p-1.5 tw:text-right">Amount</th>}
                {mode === 'adjust' && <th className="tw:p-1.5 tw:text-right">Difference</th>}
                <th className="tw:w-8" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const item = itemOf(line.itemId);
                const have = line.itemId ? stockOf(line.itemId) : null;
                const short = mode !== 'in' && mode !== 'adjust' && have !== null && Number(line.qty) > have;
                const difference = mode === 'adjust' && line.itemId && line.countedQty !== '' ? Number(line.countedQty) - have : null;
                return (
                  <tr key={line.key} className="tw:border-t tw:border-border">
                    <td className="tw:min-w-[220px] tw:p-1"><SelectBox options={options} value={line.itemId} onValueChange={setLine(line.key, 'itemId')} placeholder="Pick the item" /></td>
                    {mode !== 'in' && <td className={`tw:p-1 tw:text-right ${short ? 'tw:font-bold tw:text-destructive' : ''}`}>{have === null ? '' : `${qtyText(have)} ${item ? item.unit : ''}`}</td>}
                    <td className="tw:w-24 tw:p-1">
                      <Input inputMode="decimal" value={mode === 'adjust' ? line.countedQty : line.qty}
                        onChange={(event) => setLine(line.key, mode === 'adjust' ? 'countedQty' : 'qty')(numberOnly(event.target.value))} />
                    </td>
                    {mode === 'in' && <td className="tw:w-28 tw:p-1"><Input inputMode="decimal" value={line.rate} onChange={(event) => setLine(line.key, 'rate')(numberOnly(event.target.value))} /></td>}
                    {mode === 'in' && <td className="tw:p-1 tw:text-right">{rupees((Number(line.qty) || 0) * (Number(line.rate) || 0))}</td>}
                    {mode === 'adjust' && <td className={`tw:p-1 tw:text-right ${difference ? 'tw:font-bold tw:text-warning' : ''}`}>{difference === null ? '' : (difference > 0 ? '+' : '') + qtyText(difference)}</td>}
                    <td className="tw:p-1">
                      {lines.length > 1 && (
                        <Button variant="ghost" size="icon-sm" title="Remove the line" aria-label="Remove the line"
                          onClick={() => setLines((current) => current.filter((other) => other.key !== line.key))}><X /></Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="tw:flex tw:items-center tw:gap-3">
          <Button size="sm" onClick={() => setLines((current) => [...current, blankLine()])}><Plus /> Add Item</Button>
          {mode === 'in' && <span className="tw:ml-auto tw:font-bold">Total {rupees(total)}</span>}
        </div>
        {mode !== 'adjust' && (
          <Field label="Remarks (optional)" layout="col">
            <Textarea rows={2} data-allow-text="" value={form.remarks} onChange={(event) => set('remarks')(event.target.value)} />
          </Field>
        )}
      </div>
    </Modal>
  );
}
