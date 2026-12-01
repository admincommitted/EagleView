import { Key, Settings } from 'lucide-react';
import { Button, Checkbox, Field, Input, NumberInput, Section, fieldGridClass } from '@/components/ui';

export default function SecuritySection({ ctx }) {
  const { formData, setField, password, setPassword, confirmPassword, setConfirmPassword, handlePasswordReset } = ctx;
  return (
    <Section title={<span className="tw:flex tw:items-center tw:gap-1.5"><Settings className="tw:size-3.5" /> Security Settings</span>} bodyClassName={fieldGridClass()}>
      <Field label="New Password">
        <Input type="password" data-allow-text="" placeholder="New Password" value={password} onChange={(event) => setPassword(event.target.value)} />
      </Field>
      <Field label="Confirm Password">
        <Input type="password" data-allow-text="" placeholder="Confirm Password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
      </Field>
      <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
        <Button variant="default" onClick={handlePasswordReset}><Key /> Update Password Only</Button>
      </div>
      <Field label="Session Timeout (Minutes)">
        <NumberInput value={formData.sessionTimeout} onValueChange={(value) => setField('sessionTimeout', value)} />
      </Field>
      <Field label="Allow Status Updates Notifications">
        <Checkbox checked={Boolean(formData.allowStatusUpdates)} onCheckedChange={(checked) => setField('allowStatusUpdates', checked === true)} />
      </Field>
    </Section>
  );
}
