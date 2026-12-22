import { useCallback, useEffect, useState } from 'react';
import { BellRing, CalendarClock, Loader2, Mail, Plus, Save, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, Button, DataTable, DateInput, Field, Input, Modal, MultiSelect, SelectBox, Textarea } from '@/components/ui';
import askConfirm from '@/components/common/askConfirm';
import { errorMessage } from '@/services/axiosInstance';
import { usePermissions } from '../../../utils/permissions';
import { settingsApi } from '../settingsApi';
import { ALERT_GROUPS, groupLabel } from './SettingsParts/alertGroups';
import { CheckboxField } from './SettingsParts/CheckboxField';
import { CornerToast } from './SettingsParts/Notices';
import { RecordActions } from './SettingsParts/RecordsPanel';
import { SettingsCard } from './SettingsParts/SettingsCard';
import { useTimedNotice } from './SettingsParts/useTimedNotice';

// Dates that must not be missed (RoDTEP / RoSCTL, DSC, LUT, licences, bonds): the server tells them in the bell and by
// mail before they end (modules/settings/validity-alerts), and warns in the checks of a Shipping Bill.
const RIGHT = 'Validity Alerts';
const TOAST_MS = 6000;
const NEW_LINE = {
  name: '', validTill: '', leads: [15, 7, 3, 1], groups: ['ADMIN'], userIds: [], mailTo: '', sbCheck: '', schemeCodes: [], note: '', link: '', isActive: true,
};
const NO_SB_CHECK = 'No check on the Shipping Bill';
const SB_CHECKS = [
  { value: 'RODTEP', label: 'Items claiming RoDTEP' },
  { value: 'ROSCTL', label: 'Items claiming RoSCTL (60, 61, 64, 65)' },
  { value: 'CODES', label: 'Items of these scheme codes' },
];

const listOf = (text) => String(text || '').split(/[,;\s]+/).map((part) => part.trim()).filter(Boolean);
const dashDay = (iso) => String(iso || '').split('-').reverse().join('-');
const whenText = (iso) => {
  const date = new Date(iso || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const formOf = (line) => ({ ...NEW_LINE, ...line, leads: (line.leads || []).join(', '), schemeCodes: (line.schemeCodes || []).join(', ') });
const lineOf = (form) => ({ ...form, leads: listOf(form.leads).map(Number), schemeCodes: listOf(form.schemeCodes) });

function StatusBadge({ line }) {
  if (!line.isActive) return <Badge variant="neutral">OFF</Badge>;
  const { daysLeft } = line;
  if (daysLeft < 0) return <Badge variant="danger">ENDED {-daysLeft} DAY{daysLeft === -1 ? '' : 'S'} AGO</Badge>;
  if (daysLeft === 0) return <Badge variant="danger">LAST DAY TODAY</Badge>;
  const variant = daysLeft <= Math.max(...line.leads) ? 'warning' : 'success';
  return <Badge variant={variant}>{daysLeft} DAY{daysLeft === 1 ? '' : 'S'} LEFT</Badge>;
}

function LineModal({ line, users, onClose, onSave }) {
  const [form, setForm] = useState(() => formOf(line));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const setValue = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const typed = (name) => ({ value: form[name], onChange: (event) => setValue(name, event.target.value), 'data-allow-text': '' });

  const save = async () => {
    setSaving(true);
    setProblem('');
    try {
      await onSave(lineOf(form));
    } catch (error) {
      setProblem(errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} width={720} closeOnOutside={false} title={line.id ? 'Edit Validity Alert' : 'New Validity Alert'}
      footer={(
        <>
          <Button size="lg" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="default" size="lg" onClick={save} disabled={saving}>{saving ? <Loader2 className="tw:animate-spin" /> : <Save />} Save</Button>
        </>
      )}>
      {problem && <p role="alert" className="tw:m-0 tw:mb-3 tw:rounded-md tw:bg-destructive/10 tw:p-2.5 tw:text-entry tw:font-semibold tw:text-destructive">{problem}</p>}
      <div className="tw:grid tw:grid-cols-1 tw:gap-3 tw:sm:grid-cols-2">
        <Field layout="col" label="What" required>
          <Input {...typed('name')} maxLength={80} className="tw:normal-case" placeholder="e.g. LUT 2026-27, DSC of Mr. Sharma, Customs bond" autoFocus />
        </Field>
        <Field layout="col" label="Valid Till" required>
          <DateInput value={form.validTill} onValueChange={(day) => setValue('validTill', day)} />
        </Field>
        <Field layout="col" label="Tell how many days before" required note="It is also told on the last day and once after it.">
          <Input {...typed('leads')} placeholder="15, 7, 3, 1" />
        </Field>
        <Field layout="col" label="Bell alert to (groups)">
          <MultiSelect options={ALERT_GROUPS} value={form.groups} onValueChange={(groups) => setValue('groups', groups)} placeholder="No group" />
        </Field>
        <Field layout="col" label="Bell alert to (users)">
          <MultiSelect options={users} value={form.userIds} onValueChange={(ids) => setValue('userIds', ids)} placeholder="No one by name" maxChips={2} />
        </Field>
        <Field layout="col" label="Mail also to" note="Besides the addresses in the Mail box of this page.">
          <Input {...typed('mailTo')} className="tw:normal-case" placeholder="accounts@committedcargo.com" />
        </Field>
        <Field layout="col" label="Warn when a Shipping Bill has">
          <SelectBox className="tw:w-full" options={SB_CHECKS} clearable clearLabel={NO_SB_CHECK} placeholder={NO_SB_CHECK} value={form.sbCheck} onValueChange={(check) => setValue('sbCheck', check)} />
        </Field>
        {form.sbCheck === 'CODES' && (
          <Field layout="col" label="Scheme codes" required>
            <Input {...typed('schemeCodes')} placeholder="03, 21" />
          </Field>
        )}
        <Field layout="col" label="Page to open from the alert" className="tw:sm:col-span-2">
          <Input {...typed('link')} maxLength={250} className="tw:normal-case" placeholder="https://..." />
        </Field>
        <Field layout="col" label="Note (shown in the alert)" className="tw:sm:col-span-2">
          <Textarea {...typed('note')} maxLength={300} rows={2} className="tw:normal-case" placeholder="e.g. Renew on the GST portal before 31 March" />
        </Field>
        <CheckboxField label="Active" note="Untick to keep the line without alerts." checked={form.isActive} onCheckedChange={(isActive) => setValue('isActive', isActive)} />
      </div>
    </Modal>
  );
}

function LastRun({ last }) {
  if (!last) return <>Not run yet - it runs by itself every hour from 9:15 in the morning to 7:15 in the evening.</>;
  const told = [last.rung?.length ? `bell: ${last.rung.join(', ')}` : '', last.mailed?.length ? `mail: ${last.mailed.join(', ')}` : ''].filter(Boolean).join(' | ');
  return (
    <>
      Last run {whenText(last.at)}{last.by && last.by !== 'Auto' ? ` (by ${last.by})` : ''}: {told || 'nothing new to tell'}
      {last.failed?.length > 0 && <span className="tw:text-destructive"> - not mailed: {last.failed.join('; ')}</span>}
    </>
  );
}

export default function ValidityAlertsTab() {
  const permissions = usePermissions();
  const mayEdit = permissions.canEdit(RIGHT) && (permissions.isAdmin || permissions.restricted);
  const mayDelete = permissions.canDelete(RIGHT) && (permissions.isAdmin || permissions.restricted);
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [mailOn, setMailOn] = useState(true);
  const [mailTo, setMailTo] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState('');
  const [loadError, setLoadError] = useState('');
  const [notice, showNotice] = useTimedNotice(TOAST_MS);

  const take = (reply) => {
    setData(reply);
    setMailOn(reply.mailOn);
    setMailTo(reply.mailTo);
  };

  const load = useCallback(async () => {
    try {
      const [list, choices] = await Promise.all([settingsApi.validityAlerts(), settingsApi.validityRecipients()]);
      take(list);
      setUsers(choices.users.map((user) => ({ value: user.id, label: user.department ? `${user.name} (${user.department})` : user.name })));
      setLoadError('');
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = async (id, action) => {
    setBusy(id);
    try {
      showNotice(await action());
    } catch (error) {
      showNotice(errorMessage(error), 'error');
    } finally {
      setBusy('');
    }
  };

  // the saved lines are taken from the reply; what is typed in the mail box and not saved yet stays
  const takeLines = (reply) => setData(reply);

  const saveLine = async (line) => {
    takeLines(editing.id ? await settingsApi.updateValidityAlert(editing.id, line) : await settingsApi.addValidityAlert(line));
    setEditing(null);
    showNotice(`${line.name} saved`);
  };

  const removeLine = async (line) => {
    const sure = await askConfirm({ title: 'Delete this alert?', message: `${line.name} (valid till ${dashDay(line.validTill)}) will no longer be told.`, okLabel: 'Delete', cancelLabel: 'Keep', tone: 'danger' });
    if (sure) await run('delete', async () => { takeLines(await settingsApi.deleteValidityAlert(line.id)); return `${line.name} deleted`; });
  };

  const saveMail = async () => take(await settingsApi.saveValidityMail({ mailOn, mailTo }));
  const saveMailOnly = () => run('save', async () => { await saveMail(); return 'Mail settings saved'; });
  const sendTest = () => run('test', async () => {
    await saveMail();
    const { mailedTo } = await settingsApi.testValidityAlerts();
    return mailedTo ? `Test alert is in your bell, and the test mail went to ${mailedTo}` : 'Test alert is in your bell. No mail: enter an e-mail id first';
  });
  const tellNow = () => run('run', async () => {
    await saveMail();
    const { busy: isRunning, rung = [], mailed = [], failed = [] } = await settingsApi.runValidityAlerts();
    if (isRunning) return 'It is running already - try again in a minute';
    takeLines(await settingsApi.validityAlerts());
    if (failed.length) throw new Error(`Not mailed: ${failed.join('; ')}`);
    return rung.length || mailed.length ? `Told now: ${[...new Set([...rung, ...mailed])].join(', ')}` : 'Nothing new to tell today';
  });

  const nameOfUser = (id) => users.find((user) => user.value === id)?.label || `User ${id}`;
  const toldText = (line) => [...line.groups.map(groupLabel), ...line.userIds.map(nameOfUser), line.mailTo].filter(Boolean).join(', ');

  const columns = [
    {
      key: 'name', header: 'What', className: 'tw:whitespace-normal tw:align-top',
      cell: (line) => (
        <>
          <b>{line.name}</b>
          {line.note && <div className="tw:text-[11px] tw:text-muted-foreground">{line.note}</div>}
        </>
      ),
    },
    { key: 'validTill', header: 'Valid Till', className: 'tw:align-top tw:font-semibold', cell: (line) => dashDay(line.validTill) },
    { key: 'status', header: 'Status', className: 'tw:align-top', cell: (line) => <StatusBadge line={line} /> },
    { key: 'leads', header: 'Days Before', className: 'tw:align-top', cell: (line) => line.leads.join(', ') },
    { key: 'told', header: 'Who Is Told', className: 'tw:whitespace-normal tw:align-top', cell: toldText },
    {
      key: 'sbCheck', header: 'Shipping Bill Check', className: 'tw:whitespace-normal tw:align-top',
      cell: (line) => (line.sbCheck === 'CODES' ? `Scheme ${line.schemeCodes.join(', ')}` : { RODTEP: 'RoDTEP claim', ROSCTL: 'RoSCTL claim' }[line.sbCheck] || '-'),
    },
    ...(mayEdit ? [{
      key: 'actions', header: '', align: 'right', className: 'tw:align-top',
      cell: (line) => <RecordActions onEdit={() => setEditing(line)} onDelete={mayDelete ? () => removeLine(line) : undefined} />,
    }] : []),
  ];

  const actions = [
    { id: 'save', label: 'Save', icon: Save, variant: 'default', onClick: saveMailOnly },
    { id: 'test', label: 'Send a test', icon: Send, onClick: sendTest, title: 'A test alert in your own bell, and a test mail of the whole list to the addresses above' },
    { id: 'run', label: 'Tell now', icon: BellRing, onClick: tellNow, title: 'Sends the alerts that are due today and were not sent yet' },
  ];

  return (
    <div className="tw:flex tw:flex-col tw:gap-4">
      <CornerToast notice={notice} />
      {loadError && <p role="alert" className="tw:m-0 tw:rounded-md tw:bg-destructive/10 tw:p-2.5 tw:text-entry tw:font-semibold tw:text-destructive">Could not read the list: {loadError}</p>}

      <SettingsCard icon={CalendarClock} title="Validity Alerts" className="tw:normal-case"
        description="Schemes, DSC, LUT, licences, bonds: told in the bell and by mail before the date ends. A scheme is also checked when a Shipping Bill is validated - as a warning, it never stops the filing."
        actions={mayEdit && data && <Button variant="default" size="lg" onClick={() => setEditing(NEW_LINE)}><Plus /> Add</Button>}>
        <DataTable columns={columns} rows={data?.lines || []} stickyHeader={false} emptyText={data ? 'No dates in the list yet' : 'Loading...'}
          rowClassName={(line) => cn(!line.isActive && 'tw:opacity-55')} />
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">When a new notification extends a scheme, change its date here: the alerts start again for the new date.</p>
      </SettingsCard>

      <SettingsCard icon={Mail} title="Mail" className="tw:normal-case" description="Sent with the SMTP of Settings > Email. The bell alerts go to the users of each line, with or without the mail.">
        <div className="tw:flex tw:flex-col tw:gap-3 tw:md:flex-row tw:md:items-end">
          <Field layout="col" label="Send every alert to" className="tw:flex-1" note="More than one: separate with a comma. Empty = only the addresses given on a line.">
            <Input className="tw:normal-case" data-allow-text="" value={mailTo} disabled={!mayEdit} onChange={(event) => setMailTo(event.target.value)} placeholder="name@committedcargo.com" />
          </Field>
          <CheckboxField label="Send mails" checked={mailOn} disabled={!mayEdit} onCheckedChange={setMailOn} className="tw:md:pb-5" />
        </div>
        {mayEdit && (
          <div className="tw:flex tw:flex-wrap tw:gap-2">
            {actions.map(({ id, label, icon: Icon, variant, onClick, title }) => (
              <Button key={id} variant={variant} size="lg" title={title} disabled={Boolean(busy) || !data} onClick={onClick}>
                {busy === id ? <Loader2 className="tw:animate-spin" /> : <Icon />}{label}
              </Button>
            ))}
          </div>
        )}
        <div className="tw:text-[11px] tw:text-muted-foreground"><LastRun last={data?.last} /></div>
      </SettingsCard>

      {editing && <LineModal line={editing} users={users} onClose={() => setEditing(null)} onSave={saveLine} />}
    </div>
  );
}
