// Asset categories: add a new kind of asset any time, and the boxes it carries (text, number, date, list, yes/no);
// a date box can be made an expiry alert. The asset code of a category starts with its code (LAP-0001).
import { useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, Checkbox, DataTable, Field, Input, Modal, SelectBox } from '@/components/ui';
import { purchaseApi } from './purchaseApi';

const TYPE_OPTIONS = [
  { value: 'text', label: 'Text' }, { value: 'number', label: 'Number' }, { value: 'date', label: 'Date' },
  { value: 'select', label: 'List (choices)' }, { value: 'yesno', label: 'Yes / No' },
];
const GROUPS = ['IT', 'Vehicle', 'Electrical', 'Machine', 'Furniture', 'Software', 'Other'];
const blankField = () => ({ uid: Math.random(), label: '', type: 'text', options: '', required: false, alert: false });

function CategoryDialog({ category, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    name: '', code: '', groupName: 'Other', trackBy: 'UNIT', isActive: true, ...(category || {}),
    fields: (category ? category.fields : []).map((field) => ({ ...field, uid: Math.random(), options: (field.options || []).join(', ') })),
  }));
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const setField = (uid, key, value) => set('fields')(form.fields.map((field) => (field.uid === uid ? { ...field, [key]: value } : field)));
  const move = (index, step) => {
    const fields = [...form.fields];
    const [moved] = fields.splice(index, 1);
    fields.splice(index + step, 0, moved);
    set('fields')(fields);
  };
  const save = async () => {
    setSaving(true);
    try {
      await purchaseApi.saveAssetCategory({ ...form, fields: form.fields.filter((field) => field.label.trim()) });
      toast.success(`${form.name} saved`);
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
      setSaving(false);
    }
  };
  return (
    <Modal open title={category ? `Edit Category - ${category.name}` : 'New Asset Category'} width={860} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save Category'}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <div className="tw:grid tw:grid-cols-2 tw:gap-3 tw:md:grid-cols-4">
          <Field label="Category Name" layout="col"><Input data-allow-text="" placeholder="CCTV Camera" value={form.name} onChange={(event) => set('name')(event.target.value)} /></Field>
          <Field label="Code (2-6 letters)" layout="col"><Input data-allow-text="" placeholder="CCTV" value={form.code} onChange={(event) => set('code')(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} /></Field>
          <Field label="Group" layout="col"><SelectBox options={GROUPS} value={form.groupName || 'Other'} onValueChange={(value) => set('groupName')(value || 'Other')} /></Field>
          <Field label="Kept As" layout="col">
            <SelectBox options={[{ value: 'UNIT', label: 'One code per piece' }, { value: 'COUNT', label: 'Count per place' }]} value={form.trackBy} onValueChange={(value) => set('trackBy')(value || 'UNIT')} />
          </Field>
        </div>
        <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-entry">
          <Checkbox checked={form.isActive !== false} onCheckedChange={(checked) => set('isActive')(checked === true)} /> Active
        </label>

        <div className="tw:text-entry tw:font-bold">Boxes of this category</div>
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
          Brand, model, serial no., branch, value, warranty and own / rent are on every asset already. Add here only what is special to this kind.
          Tick Alert on a date box (insurance, PUC, stamping ...) to get it in the expiry mail.
        </p>
        {form.fields.map((field, index) => (
          <div key={field.uid} className="tw:grid tw:grid-cols-[1fr_140px_1fr_auto_auto_auto] tw:items-center tw:gap-2">
            <Input data-allow-text="" placeholder="Box name, e.g. RAM" value={field.label} onChange={(event) => setField(field.uid, 'label', event.target.value)} />
            <SelectBox options={TYPE_OPTIONS} value={field.type} onValueChange={(value) => setField(field.uid, 'type', value || 'text')} />
            {field.type === 'select'
              ? <Input data-allow-text="" placeholder="Choices, comma separated" value={field.options} onChange={(event) => setField(field.uid, 'options', event.target.value)} />
              : <span className="tw:text-[11px] tw:text-muted-foreground">{field.key ? `key: ${field.key}` : ''}</span>}
            <label className="tw:flex tw:items-center tw:gap-1 tw:text-[11px]"><Checkbox checked={!!field.required} onCheckedChange={(checked) => setField(field.uid, 'required', checked === true)} /> Must fill</label>
            <label className={`tw:flex tw:items-center tw:gap-1 tw:text-[11px] ${field.type === 'date' ? '' : 'tw:invisible'}`}>
              <Checkbox checked={!!field.alert} onCheckedChange={(checked) => setField(field.uid, 'alert', checked === true)} /> Alert
            </label>
            <div className="tw:flex">
              <Button size="icon-sm" variant="ghost" disabled={!index} title="Move up" aria-label="Move up" onClick={() => move(index, -1)}><ArrowUp /></Button>
              <Button size="icon-sm" variant="ghost" disabled={index === form.fields.length - 1} title="Move down" aria-label="Move down" onClick={() => move(index, 1)}><ArrowDown /></Button>
              <Button size="icon-sm" variant="ghost" title="Remove the box" aria-label="Remove the box" onClick={() => set('fields')(form.fields.filter((other) => other.uid !== field.uid))}><X /></Button>
            </div>
          </div>
        ))}
        <div><Button size="sm" onClick={() => set('fields')([...form.fields, blankField()])}><Plus /> Add Box</Button></div>
      </div>
    </Modal>
  );
}

export default function AssetCategoriesTab({ categories, assets, onChanged }) {
  const [editing, setEditing] = useState(null);
  const countOf = (category) => assets.filter((asset) => String(asset.categoryId) === String(category.id) && asset.status !== 'DISCARDED').length;
  const remove = async (category) => {
    if (!window.confirm(`Delete the category ${category.name}?`)) return;
    try {
      await purchaseApi.deleteAssetCategory(category.id);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not delete');
    }
  };
  const columns = [
    { key: 'code', header: 'Code', cell: (row) => <b className="tw:text-primary">{row.code}</b> },
    { key: 'name', header: 'Category', cell: (row) => <b>{row.name}</b> },
    { key: 'groupName', header: 'Group' },
    { key: 'trackBy', header: 'Kept As', cell: (row) => (row.trackBy === 'COUNT' ? 'Count per place' : 'One code per piece') },
    {
      key: 'fields', header: 'Boxes', className: 'tw:whitespace-normal',
      cell: (row) => row.fields.map((field) => `${field.label}${field.alert ? ' (alert)' : ''}`).join(', ') || '-',
    },
    { key: 'count', header: 'Assets', align: 'right', cell: (row) => countOf(row) },
    { key: 'isActive', header: '', cell: (row) => (row.isActive ? null : <Badge variant="secondary">NOT ACTIVE</Badge>) },
    {
      key: 'action', header: '',
      cell: (row) => (
        <div className="tw:flex tw:gap-1.5">
          <Button size="sm" onClick={() => setEditing(row)}><Pencil /> Edit</Button>
          {!countOf(row) && <Button size="sm" variant="destructive" onClick={() => remove(row)}><Trash2 /></Button>}
        </div>
      ),
    },
  ];
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div><Button variant="default" onClick={() => setEditing({})}><Plus /> New Category</Button></div>
      <Card><CardContent className="tw:p-3 tw:md:p-5"><DataTable columns={columns} rows={categories} emptyText="Loading..." className="tw:text-entry" /></CardContent></Card>
      {editing && <CategoryDialog category={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); }} />}
    </div>
  );
}
