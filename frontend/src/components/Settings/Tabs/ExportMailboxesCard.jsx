// Settings > Email > "Mailboxes for export documents": the office mailboxes the clients' invoices arrive in.
// Customs > Export > AI Read Documents > "From the mailbox" lists the mails of these mailboxes. A mailbox is only
// ever read; its app password is kept on the server and never shown again.
import { useCallback, useEffect, useState } from 'react';
import { Inbox, Plus, TestTube2, Trash2 } from 'lucide-react';
import { Button, Field, Input, PasswordInput } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import askConfirm from '../../common/askConfirm';
import { deleteData, getData, postData } from '../settingsApi';
import { CornerToast } from './SettingsParts/Notices';
import { SettingsCard } from './SettingsParts/SettingsCard';
import { useTimedNotice } from './SettingsParts/useTimedNotice';

const TOAST_MS = 5000;
const EMPTY_FORM = { email: '', appPassword: '', host: 'imap.gmail.com', port: '993' };

export default function ExportMailboxesCard() {
  const [mailboxes, setMailboxes] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState('');
  const [notice, showNotice] = useTimedNotice(TOAST_MS);

  const load = useCallback(async () => {
    try {
      const reply = await getData('/export-mail/settings');
      setMailboxes(Array.isArray(reply?.data) ? reply.data : []);
    } catch (error) {
      showNotice(errorMessage(error), 'error');
    }
  }, [showNotice]);
  useEffect(() => { load(); }, [load]);

  const setField = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));

  const addMailbox = async () => {
    setBusy('add');
    try {
      const reply = await postData('/export-mail/settings', form);
      setForm(EMPTY_FORM);
      await load();
      showNotice(`${reply?.data?.email || 'The mailbox'} is saved. Press Test to check the login.`);
    } catch (error) {
      showNotice(errorMessage(error), 'error');
    } finally {
      setBusy('');
    }
  };

  const testMailbox = async (mailbox) => {
    setBusy(`test-${mailbox.id}`);
    try {
      const reply = await postData(`/export-mail/settings/${mailbox.id}/test`, {});
      showNotice(reply?.message || 'No answer from the mailbox.', reply?.success ? 'success' : 'error');
    } catch (error) {
      showNotice(errorMessage(error), 'error');
    } finally {
      setBusy('');
    }
  };

  const removeMailbox = async (mailbox) => {
    const remove = await askConfirm({ title: 'Take this mailbox off the list?', message: `${mailbox.email} will no longer be read by EagleView. The mailbox itself is not touched.`, okLabel: 'Take it off', cancelLabel: 'Keep it', tone: 'danger' });
    if (!remove) return;
    setBusy(`remove-${mailbox.id}`);
    try {
      await deleteData(`/export-mail/settings/${mailbox.id}`);
      await load();
    } catch (error) {
      showNotice(errorMessage(error), 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <SettingsCard icon={Inbox} title="Mailboxes for export documents"
      description="The office mailboxes the clients' invoices arrive in. Export > AI Read Documents > From the mailbox lists their mails. A mailbox is only read: no mail is marked read, moved or deleted.">
      <div className="tw:flex tw:flex-col tw:gap-3">
        {mailboxes.length === 0 && <p className="tw:m-0 tw:text-entry tw:text-muted-foreground">No mailbox added yet.</p>}
        {mailboxes.map((mailbox) => (
          <div key={mailbox.id} className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:rounded tw:border tw:border-border tw:px-2.5 tw:py-1.5 tw:text-entry">
            <span className="tw:min-w-0 tw:flex-1 tw:truncate tw:font-semibold tw:normal-case">{mailbox.email}</span>
            <span className="tw:text-muted-foreground tw:normal-case">{mailbox.host}:{mailbox.port}</span>
            <span className={mailbox.hasPassword ? 'tw:text-success' : 'tw:text-destructive'}>{mailbox.hasPassword ? 'App password saved' : 'App password cannot be read - add the mailbox again'}</span>
            <Button size="sm" disabled={Boolean(busy)} onClick={() => testMailbox(mailbox)}><TestTube2 /> {busy === `test-${mailbox.id}` ? 'Testing...' : 'Test'}</Button>
            <Button size="sm" variant="destructive" disabled={Boolean(busy)} onClick={() => removeMailbox(mailbox)}><Trash2 /> Remove</Button>
          </div>
        ))}
        <div className="tw:grid tw:grid-cols-1 tw:items-end tw:gap-2.5 tw:md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_90px_auto]">
          <Field label="Mail address" layout="col">
            <Input type="email" data-allow-text="" className="tw:normal-case" placeholder="docs@yourcompany.com" value={form.email} onChange={setField('email')} />
          </Field>
          <Field label="App password" layout="col">
            <PasswordInput autoComplete="new-password" placeholder="16 letters from Google" value={form.appPassword} onChange={setField('appPassword')} />
          </Field>
          <Field label="IMAP host" layout="col">
            <Input data-allow-text="" className="tw:normal-case" value={form.host} onChange={setField('host')} />
          </Field>
          <Field label="Port" layout="col">
            <Input inputMode="numeric" value={form.port} onChange={setField('port')} />
          </Field>
          <Button variant="default" disabled={Boolean(busy) || !form.email.trim() || !form.appPassword.trim()} onClick={addMailbox}><Plus /> {busy === 'add' ? 'Saving...' : 'Add mailbox'}</Button>
        </div>
        <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">
          For a Google Workspace / Gmail mailbox: turn on 2-Step Verification for that mail address, make an app password in its Google account, and make sure IMAP is allowed for it.
        </p>
      </div>
      <CornerToast notice={notice} />
    </SettingsCard>
  );
}
