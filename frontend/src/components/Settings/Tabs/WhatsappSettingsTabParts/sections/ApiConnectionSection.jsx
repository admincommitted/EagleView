import { Loader2, MessageCircle, Save, Shield, TestTube2 } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, Checkbox, Field, FieldGrid, Input, PasswordInput, SelectBox } from '@/components/ui';
import { PROVIDERS } from '../whatsappOptions';

const templateNameOnly = (text) => text.toLowerCase().replace(/[^a-z0-9_]/g, '');

function ApprovedTemplateBox({ apiSettings, setApi }) {
  const isMsg91 = apiSettings.whatsapp_provider === 'msg91';
  return (
    <div className="tw:flex tw:flex-col tw:gap-2 tw:rounded-lg tw:border tw:border-dashed tw:border-primary/40 tw:bg-primary/10 tw:p-3">
      <div className="tw:text-[11px] tw:font-bold tw:text-head">Approved WhatsApp template (needed to message a customer first)</div>
      <div className="tw:text-[11px] tw:text-head">
        WhatsApp delivers a plain text only if the customer messaged you in the last 24 hours. For status updates, create a template with 3 values and get it approved: {'{{1}}'} = party name, {'{{2}}'} = AWB / job / BE no, {'{{3}}'} = status. Leave the name empty to send plain text.
      </div>
      <FieldGrid>
        <Field label="Template name">
          <Input data-allow-text value={apiSettings.whatsapp_template_name} onChange={(event) => setApi('whatsapp_template_name')(templateNameOnly(event.target.value))} placeholder="shipment_status" />
        </Field>
        <Field label="Language">
          <Input data-allow-text value={apiSettings.whatsapp_template_lang} onChange={(event) => setApi('whatsapp_template_lang')(event.target.value.trim())} placeholder="en" />
        </Field>
        {isMsg91 && (
          <Field label="Namespace (from MSG91)">
            <Input data-allow-text value={apiSettings.whatsapp_template_namespace} onChange={(event) => setApi('whatsapp_template_namespace')(event.target.value.trim())} placeholder="optional" />
          </Field>
        )}
      </FieldGrid>
    </div>
  );
}

function ApiConfiguration({ ctx }) {
  const { apiSettings, handleSaveApi, savingApi, setApi } = ctx;
  const provider = apiSettings.whatsapp_provider;
  return (
    <Card>
      <CardHeader><CardTitle icon={<Shield />}>API Configuration</CardTitle></CardHeader>
      <CardContent className="tw:gap-3.5">
        <FieldGrid>
          <Field label="API Provider" note={PROVIDERS.find((option) => option.value === provider)?.desc}>
            <SelectBox options={PROVIDERS} value={provider} onValueChange={setApi('whatsapp_provider')} className="tw:w-full" />
          </Field>
          <Field label="API Key">
            <PasswordInput value={apiSettings.whatsapp_api_key} onChange={(event) => setApi('whatsapp_api_key')(event.target.value)} placeholder="Enter API key..." />
          </Field>
          {provider === '2factor' ? (
            <Field label="Sender ID">
              <Input data-allow-text value={apiSettings.whatsapp_sender_id} onChange={(event) => setApi('whatsapp_sender_id')(event.target.value.toUpperCase())} placeholder="EAGLEV" maxLength={6} />
            </Field>
          ) : (
            <Field label={provider === 'meta' ? 'Phone Number ID' : 'From Number'}>
              <Input data-allow-text value={apiSettings.whatsapp_from_number} onChange={(event) => setApi('whatsapp_from_number')(event.target.value.trim())} placeholder={provider === 'meta' ? 'e.g. 106540352242922' : '+91XXXXXXXXXX'} />
            </Field>
          )}
          {provider === 'meta' && (
            <Field label="Graph API version">
              <Input data-allow-text value={apiSettings.whatsapp_api_version} onChange={(event) => setApi('whatsapp_api_version')(event.target.value.trim())} placeholder="v21.0" />
            </Field>
          )}
          <Field label="Sending switched on" htmlFor="whatsapp-enabled">
            <Checkbox id="whatsapp-enabled" checked={String(apiSettings.whatsapp_enabled) !== 'false'} onCheckedChange={(checked) => setApi('whatsapp_enabled')(checked ? 'true' : 'false')} />
          </Field>
        </FieldGrid>
        {(provider === 'msg91' || provider === 'meta') && <ApprovedTemplateBox apiSettings={apiSettings} setApi={setApi} />}
        <Button variant="default" className="tw:self-start" onClick={handleSaveApi} disabled={savingApi}>
          {savingApi ? <Loader2 className="tw:animate-spin" /> : <Save />}{savingApi ? 'Saving...' : 'Save API Settings'}
        </Button>
      </CardContent>
    </Card>
  );
}

function ApiTestMessage({ ctx }) {
  const { apiTestNumber, handleApiTest, setApiTestNumber, testingApi } = ctx;
  return (
    <Card className="tw:border-warning/30 tw:bg-warning/5">
      <CardHeader><CardTitle icon={<TestTube2 />} className="tw:text-warning">Test API Message</CardTitle></CardHeader>
      <CardContent>
        <FieldGrid>
          <Field label="Mobile number">
            <Input value={apiTestNumber} onChange={(event) => setApiTestNumber(event.target.value)} placeholder="e.g. 9876543210" />
          </Field>
          <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
            <Button variant="success" onClick={handleApiTest} disabled={testingApi}>
              {testingApi ? <Loader2 className="tw:animate-spin" /> : <MessageCircle />}{testingApi ? 'Testing...' : 'Send Test'}
            </Button>
          </div>
        </FieldGrid>
      </CardContent>
    </Card>
  );
}

export default function ApiConnectionSection({ ctx }) {
  return (
    <>
      <ApiConfiguration ctx={ctx} />
      <ApiTestMessage ctx={ctx} />
    </>
  );
}
