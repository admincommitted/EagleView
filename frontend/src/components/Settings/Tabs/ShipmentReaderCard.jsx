// Settings > AI Configuration > "Reader for export documents": who reads the papers in Customs > Export > AI Read
// Documents - Gemini, Claude, or both (then the screen shows where the two disagree) - and the Claude API key.
// The key is kept on the server and never shown again; an empty key box keeps the saved key.
import { useEffect, useState } from 'react';
import { Bot, Save, TestTube2 } from 'lucide-react';
import { Button, Field, Input, PasswordInput, SelectBox } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { getData, postData, putData } from '../settingsApi';
import { CornerToast } from './SettingsParts/Notices';
import { SettingsCard } from './SettingsParts/SettingsCard';
import { useTimedNotice } from './SettingsParts/useTimedNotice';

const TOAST_MS = 6000;
const READER_CHOICES = [
  { value: 'gemini', label: 'Gemini only' },
  { value: 'claude', label: 'Claude only' },
  { value: 'both', label: 'Both - show where they disagree' },
];

export default function ShipmentReaderCard() {
  const [form, setForm] = useState({ reader: 'claude', claudeModel: '', claudeApiKey: '' });
  const [hasClaudeKey, setHasClaudeKey] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, showNotice] = useTimedNotice(TOAST_MS);

  const take = (data) => {
    setForm({ reader: data?.reader || 'claude', claudeModel: data?.claudeModel || '', claudeApiKey: '' });
    setHasClaudeKey(Boolean(data?.hasClaudeKey));
  };
  useEffect(() => {
    getData('/ai-extractor/shipment-reader').then((reply) => take(reply?.data)).catch((error) => showNotice(errorMessage(error), 'error'));
  }, [showNotice]);

  const needsKey = form.reader !== 'gemini' && !hasClaudeKey && !form.claudeApiKey.trim();

  const save = async () => {
    setBusy('save');
    try {
      const reply = await putData('/ai-extractor/shipment-reader', form);
      take(reply?.data);
      showNotice('Saved. Press Test to check the Claude key.');
    } catch (error) {
      showNotice(errorMessage(error), 'error');
    } finally {
      setBusy('');
    }
  };

  const test = async () => {
    setBusy('test');
    try {
      const reply = await postData('/ai-extractor/shipment-reader/test', {});
      showNotice(reply?.message || 'No answer.', reply?.success ? 'success' : 'error');
    } catch (error) {
      showNotice(errorMessage(error), 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <SettingsCard icon={Bot} title="Reader for export documents" bodyClassName="tw:pt-3"
      description="Who reads the invoice, packing list and mail in Export > AI Read Documents. With both, the window lists every value the two read differently."
      footer={(
        <>
          <Button variant="default" size="lg" disabled={Boolean(busy)} onClick={save}><Save /> {busy === 'save' ? 'Saving...' : 'Save reader'}</Button>
          <Button size="lg" disabled={Boolean(busy) || !hasClaudeKey} onClick={test}><TestTube2 /> {busy === 'test' ? 'Testing...' : 'Test Claude key'}</Button>
        </>
      )}>
      <div className="tw:grid tw:grid-cols-1 tw:gap-3 tw:md:grid-cols-2">
        <Field label="Read with" layout="col">
          <SelectBox options={READER_CHOICES} value={form.reader} onValueChange={(reader) => setForm((current) => ({ ...current, reader }))} />
        </Field>
        <Field label="Claude model" layout="col">
          <Input data-allow-text="" className="tw:normal-case" placeholder="claude-sonnet-5-6" value={form.claudeModel}
            onChange={(event) => setForm((current) => ({ ...current, claudeModel: event.target.value }))} />
        </Field>
        <Field label="Claude API key" layout="col" className="tw:md:col-span-2"
          note={hasClaudeKey ? 'A key is saved. Leave this empty to keep it, or type a new one to replace it.' : 'From the Claude Console (API keys). It is kept on the server and never shown again.'}>
          <PasswordInput autoComplete="new-password" placeholder={hasClaudeKey ? '*** (saved)' : 'sk-ant-...'} value={form.claudeApiKey}
            onChange={(event) => setForm((current) => ({ ...current, claudeApiKey: event.target.value }))} />
        </Field>
      </div>
      {needsKey && <p className="tw:m-0 tw:mt-2 tw:text-[11px] tw:text-amber-700">Without a Claude API key the documents are read with Gemini.</p>}
      <CornerToast notice={notice} />
    </SettingsCard>
  );
}
