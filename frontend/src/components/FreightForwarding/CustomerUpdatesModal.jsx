// Customer shipment updates settings: OFF until an admin switches it on (backend utils/awbNotify.js).
import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, Field, Input, Modal, Section, fieldGridClass } from '@/components/ui';
import { freightApi } from './freightApi';

const MILESTONES = [['RCS', 'Received by airline'], ['DEP', 'Departed'], ['ARR', 'Arrived'], ['RCF', 'Received at destination'], ['NFD', 'Consignee notified'], ['DLV', 'Delivered'], ['FNA', 'Rejected (FNA)'], ['FMA', 'Accepted (FMA)'], ['FOH', 'Freight on hand'], ['TFD', 'Transferred']];
// [key, label, where it is set up / what it uses]
const CHANNELS = [['email', 'Email', 'Settings → Email SMTP'], ['whatsapp', 'WhatsApp', 'Settings → WhatsApp']];
const RECIPIENTS = [['toShipper', 'Shipper', 'email / mobile saved on the AWB'], ['toConsignee', 'Consignee']];

function CheckField({ checked, onToggle, disabled, span, note, labelClassName, children }) {
  return (
    <Field label={children} span={span} note={note} labelClassName={labelClassName}>
      <Checkbox checked={checked} disabled={disabled} onCheckedChange={onToggle} />
    </Field>
  );
}

const loadFailText = (error) => 'Error: ' + (error.response ? error.response.data?.error || 'could not load' : error.message);

export default function CustomerUpdatesModal({ onClose }) {
  const [settings, setSettings] = useState(null);
  const [canEdit, setCanEdit] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const answer = await freightApi.notifySettings();
        if (answer.success) { setSettings(answer.settings); setCanEdit(Boolean(answer.canEdit)); }
        else setMessage('Error: ' + (answer.error || 'could not load'));
      } catch (error) {
        setMessage(loadFailText(error));
      }
    };
    load();
  }, []);

  const toggle = (key) => setSettings((current) => ({ ...current, [key]: !current[key] }));
  const toggleMilestone = (code) => setSettings((current) => ({
    ...current,
    milestones: current.milestones.includes(code) ? current.milestones.filter((item) => item !== code) : [...current.milestones, code],
  }));
  const save = async () => {
    setSaving(true);
    setMessage('');
    try {
      const answer = await freightApi.saveNotifySettings(settings);
      if (!answer.success) throw new Error(answer.error || 'Could not save');
      setSettings(answer.settings);
      setMessage(answer.settings.enabled ? 'Saved - customer updates are ON' : 'Saved - customer updates are OFF');
    } catch (error) {
      setMessage('Error: ' + (error.response?.data?.error || error.message || 'Could not save'));
    } finally {
      setSaving(false);
    }
  };

  const locked = !canEdit || saving;
  const footer = settings && (
    <>
      {message && <span className={cn('tw:mr-auto tw:text-entry', message.startsWith('Error') ? 'tw:text-destructive' : 'tw:text-success')}>{message}</span>}
      <Button variant="default" disabled={locked} onClick={save}><Save /> {saving ? 'Saving...' : 'Save'}</Button>
    </>
  );

  return (
    <Modal open onClose={onClose} title="Customer shipment updates" width={520} footer={footer}>
      {!settings ? <div className="tw:text-entry">{message || 'Loading...'}</div> : (
        <>
          {!canEdit && <div className="tw:rounded-sm tw:bg-[#fef3c7] tw:px-2 tw:py-1.5 tw:text-[11px] tw:text-warning">Only an admin can change these settings.</div>}
          <div className={fieldGridClass()}>
            <CheckField checked={settings.enabled} disabled={locked} onToggle={() => toggle('enabled')} span={2} labelClassName="tw:font-extrabold">Send updates to customers automatically</CheckField>
          </div>
          <div className="tw:text-[11px] tw:text-muted-foreground">When a chosen milestone comes from the airline (or is entered by hand), the customer of that AWB gets a message. For a MAWB, the shippers of its houses get it. Each milestone is sent only once.</div>
          <div className={cn('tw:flex tw:flex-col tw:gap-2.5', !settings.enabled && 'tw:opacity-50')}>
            <Section title="Send by" bodyClassName={fieldGridClass()}>
              {CHANNELS.map(([key, label, note]) => <CheckField key={key} checked={settings[key]} disabled={locked} note={note} onToggle={() => toggle(key)}>{label}</CheckField>)}
            </Section>
            <Section title="To" bodyClassName={fieldGridClass()}>
              {RECIPIENTS.map(([key, label, note]) => <CheckField key={key} checked={settings[key]} disabled={locked} note={note} onToggle={() => toggle(key)}>{label}</CheckField>)}
              <Field label="Also email (CC), comma separated">
                <Input data-allow-text disabled={locked} value={settings.ccEmails} placeholder="ops@yourcompany.com"
                  onChange={(event) => setSettings((current) => ({ ...current, ccEmails: event.target.value }))} />
              </Field>
            </Section>
            <Section title="On these milestones" bodyClassName={fieldGridClass()}>
              {MILESTONES.map(([code, name]) => (
                <CheckField key={code} checked={settings.milestones.includes(code)} disabled={locked} onToggle={() => toggleMilestone(code)}><b>{code}</b> {name}</CheckField>
              ))}
            </Section>
          </div>
        </>
      )}
    </Modal>
  );
}
