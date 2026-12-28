// For the incharge: the categories of tickets with the people who resolve each one, and the mail switch.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, Checkbox, DataTable, Field, Input, Modal, MultiSelect, SelectBox } from '@/components/ui';
import { helpdeskApi } from './helpdeskApi';
import { TYPE_OPTIONS } from './helpdeskText';

// after how many days a resolved ticket nobody answered closes by itself
const AUTO_CLOSE_OPTIONS = [
  { value: '0', label: 'Never - the owner closes it' }, { value: '1', label: 'After 1 day' }, { value: '2', label: 'After 2 days' }, { value: '3', label: 'After 3 days' },
  { value: '5', label: 'After 5 days' }, { value: '7', label: 'After 7 days' }, { value: '15', label: 'After 15 days' },
];

function CategoryDialog({ category, users, onClose, onSaved }) {
  const [form, setForm] = useState({ type: 'IT', name: '', resolverIds: [], isActive: true, sortOrder: 0, ...(category || {}) });
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((current) => ({ ...current, [key]: value }));
  const save = async () => {
    if (!String(form.name).trim()) { toast.error('Enter the name of the category'); return; }
    setSaving(true);
    try {
      await helpdeskApi.saveCategory(form);
      toast.success(`${form.name} saved`);
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
      setSaving(false);
    }
  };
  return (
    <Modal open title={category ? `Edit ${category.name}` : 'New Category'} width={480} closeOnOutside={false} onClose={onClose}
      footer={<Button variant="default" className="tw:w-full" disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save'}</Button>}>
      <div className="tw:flex tw:flex-col tw:gap-3">
        <div className="tw:grid tw:grid-cols-[120px_minmax(0,1fr)] tw:gap-3">
          <Field label="For" layout="col"><SelectBox options={TYPE_OPTIONS} value={form.type} onValueChange={(value) => set('type')(value || 'IT')} /></Field>
          <Field label="Category" layout="col" required>
            <Input data-allow-text="" required maxLength={80} placeholder="Printer / Scanner, AC / Electrical ..." value={form.name} onChange={(event) => set('name')(event.target.value)} />
          </Field>
        </div>
        <Field label="Who resolves these tickets" layout="col" hint="They are told of every new ticket of this category and can work on it">
          <MultiSelect options={users.map((user) => ({ value: user.id, label: user.department ? `${user.name} (${user.department})` : user.name }))}
            value={form.resolverIds} onValueChange={(ids) => set('resolverIds')(ids.map(Number))} placeholder="Choose the people..." maxChips={4} />
        </Field>
        <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-entry">
          <Checkbox checked={form.isActive !== false} onCheckedChange={(checked) => set('isActive')(checked === true)} /> Active (can be chosen on a new ticket)
        </label>
      </div>
    </Modal>
  );
}

const PRIORITY_HOURS = [['URGENT', 'Urgent'], ['NORMAL', 'Normal'], ['LOW', 'Low']];
const hoursOnly = (value) => value.replace(/\D/g, '').slice(0, 3);

export default function CategorySetup({ categories, mailOn, whatsappOn, autoCloseDays, slaHours, onChanged }) {
  const [users, setUsers] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [savingMail, setSavingMail] = useState(false);
  useEffect(() => { helpdeskApi.users().then(setUsers).catch(() => {}); }, []);

  const remove = async (category) => {
    if (!window.confirm(`Remove the category ${category.name}? If it has tickets it is only switched off.`)) return;
    try {
      const reply = await helpdeskApi.deleteCategory(category.id);
      toast.success(reply.switchedOff ? `${category.name} has tickets - it is switched off` : `${category.name} removed`);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not remove');
    }
  };
  // the hours as typed; saved with the button beside them
  const [hours, setHours] = useState({ URGENT: '', NORMAL: '', LOW: '' });
  useEffect(() => {
    if (slaHours) setHours({ URGENT: String(slaHours.URGENT), NORMAL: String(slaHours.NORMAL), LOW: String(slaHours.LOW) });
  }, [slaHours && slaHours.URGENT, slaHours && slaHours.NORMAL, slaHours && slaHours.LOW]);

  const saveSetting = async (changes, done) => {
    setSavingMail(true);
    try {
      await helpdeskApi.saveSettings(changes);
      toast.success(done);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
    }
    setSavingMail(false);
  };
  const setMail = (on) => saveSetting({ mailOn: on }, on ? 'An email is sent too from now on' : 'No email from now on');
  const setWhatsapp = (on) => saveSetting({ whatsappOn: on }, on ? 'A WhatsApp message is sent too from now on' : 'No WhatsApp message from now on');
  const saveHours = () => saveSetting(
    { slaHours: { URGENT: Number(hours.URGENT || 0), NORMAL: Number(hours.NORMAL || 0), LOW: Number(hours.LOW || 0) } },
    'The hours a ticket may take are saved',
  );

  const setAutoClose = (value) => {
    const days = Number(value || 0);
    if (days === Number(autoCloseDays)) return;
    saveSetting({ autoCloseDays: days }, days ? `A resolved ticket closes by itself after ${days} day(s) without an answer` : 'A resolved ticket stays until its owner closes it');
  };
  const autoCloseOptions = AUTO_CLOSE_OPTIONS.some((option) => option.value === String(autoCloseDays)) ? AUTO_CLOSE_OPTIONS : [...AUTO_CLOSE_OPTIONS, { value: String(autoCloseDays), label: `After ${autoCloseDays} days` }];

  const columns = [
    { key: 'type', header: 'For', cell: (row) => <Badge variant={row.type === 'IT' ? 'info' : 'warning'}>{row.type === 'IT' ? 'IT' : 'Admin'}</Badge> },
    { key: 'name', header: 'Category', cell: (row) => <span className="tw:font-semibold tw:normal-case">{row.name}</span> },
    {
      key: 'resolvers', header: 'Who resolves', className: 'tw:whitespace-normal tw:normal-case',
      cell: (row) => (row.resolvers.length ? row.resolvers.join(', ') : <span className="tw:text-destructive">Nobody - the incharge is told</span>),
    },
    { key: 'isActive', header: 'Active', cell: (row) => (row.isActive ? 'Yes' : <span className="tw:text-muted-foreground">Switched off</span>) },
    {
      key: 'actions', header: '', align: 'right',
      cell: (row) => (
        <span className="tw:flex tw:justify-end tw:gap-1">
          <Button size="icon-sm" title={`Edit ${row.name}`} aria-label={`Edit ${row.name}`} onClick={() => setDialog({ category: row })}><Pencil /></Button>
          <Button size="icon-sm" variant="destructive" title={`Remove ${row.name}`} aria-label={`Remove ${row.name}`} onClick={() => remove(row)}><Trash2 /></Button>
        </span>
      ),
    },
  ];

  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <Field label="Resolved ticket nobody answers" layout="col" hint="The owner is told when it closes and can still open it again">
          <SelectBox className="tw:w-60" options={autoCloseOptions} value={String(autoCloseDays)} disabled={savingMail} onValueChange={setAutoClose} />
        </Field>
        {PRIORITY_HOURS.map(([priority, label]) => (
          <Field key={priority} label={`${label}: hours to resolve`} layout="col">
            <Input className="tw:w-24" inputMode="numeric" data-allow-text="" placeholder="0 = no alert" value={hours[priority]} disabled={savingMail}
              onChange={(event) => setHours((current) => ({ ...current, [priority]: hoursOnly(event.target.value) }))} />
          </Field>
        ))}
        <Button disabled={savingMail} title="A ticket Open or In Progress longer than this is late: the person it is with and the incharge are told once a day" onClick={saveHours}>Save Hours</Button>
        <Button variant="default" className="tw:ml-auto" onClick={() => setDialog({ category: null })}><Plus /> New Category</Button>
      </div>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-6 tw:gap-y-2 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
        <span className="tw:text-entry tw:font-semibold">Besides the bell, tell people by:</span>
        <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-entry">
          <Checkbox checked={mailOn} disabled={savingMail} onCheckedChange={(checked) => setMail(checked === true)} />
          Email (the SMTP of Settings &gt; Email)
        </label>
        <label className="tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:text-entry">
          <Checkbox checked={whatsappOn} disabled={savingMail} onCheckedChange={(checked) => setWhatsapp(checked === true)} />
          WhatsApp (the company WhatsApp of Settings &gt; WhatsApp, to the mobile number of each user)
        </label>
      </div>
      <p className="tw:m-0 tw:text-[11px] tw:normal-case tw:text-muted-foreground">
        Every user can raise a ticket. The people named on a category work on its tickets. The incharge - an admin, or a user with the Edit right of
        &quot;Help Desk&quot; in User Management - sees every ticket and keeps this list; the View right lets a user read every ticket.
      </p>
      <Card>
        <CardContent className="tw:p-3 tw:md:p-5">
          <DataTable columns={columns} rows={categories} emptyText="No category yet" className="tw:text-entry" />
        </CardContent>
      </Card>
      {dialog && <CategoryDialog category={dialog.category} users={users} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); onChanged(); }} />}
    </div>
  );
}
