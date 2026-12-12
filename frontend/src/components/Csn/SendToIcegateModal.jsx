// The window before a CSN file goes straight to ICEGATE: which file, the PIN of the DSC token, and the choice between
// sending it and only downloading the signed file (to check on filesign.icegate.gov.in first). The PIN is used for
// this one signing and kept nowhere.
import { useState } from 'react';
import { Download, Send } from 'lucide-react';
import { Button, Field, Input, Modal } from '@/components/ui';
import { whenText } from './csnConfig';

const FORM_ID = 'csn-send-form';

export default function SendToIcegateModal({ filing, busy, onSend, onSignOnly, onClose }) {
  const [pin, setPin] = useState('');
  const isWorking = Boolean(busy);
  const submit = (event) => {
    event.preventDefault();
    if (pin) onSend(pin);
  };

  return (
    <Modal
      open
      width={520}
      closeOnOutside={false}
      title="Send to ICEGATE"
      description="The file is signed with the DSC token and uploaded to ICEGATE"
      onClose={() => { if (!isWorking) onClose(); }}
      footer={(
        <>
          <Button
            className="tw:mr-auto"
            disabled={!pin || isWorking}
            title="Signs the file and downloads it. Nothing goes to ICEGATE: check it on filesign.icegate.gov.in (Verify)."
            onClick={() => onSignOnly(pin)}
          >
            <Download /> {busy === 'sign' ? 'Signing...' : 'Download signed file (not sent)'}
          </Button>
          <Button disabled={isWorking} onClick={onClose}>Cancel</Button>
          <Button type="submit" form={FORM_ID} variant="success" disabled={!pin || isWorking}>
            <Send /> {busy === 'send' ? 'Sending...' : 'Send to ICEGATE'}
          </Button>
        </>
      )}
    >
      <form id={FORM_ID} onSubmit={submit} className="tw:flex tw:flex-col tw:gap-3 tw:text-entry">
        <div>
          <div className="tw:font-bold tw:break-all">{filing.fileName}</div>
          <div className="tw:text-muted-foreground">{filing.kindName || filing.kind} file, made {whenText(filing.createdAt)} by {filing.madeBy || '-'}. It goes as it was made then.</div>
        </div>
        <p className="tw:m-0 tw:rounded-md tw:border tw:border-warning/40 tw:bg-warning/10 tw:p-2.5">
          This files the CSN with customs for real: there is no test run. ICEGATE first answers only that it took the
          file; what customs says comes later, with <strong>Get reply</strong>.
        </p>
        <Field label="PIN of the DSC token" layout="col" note="The Local Signer must be running with the token plugged in">
          <Input type="password" autoComplete="off" autoFocus value={pin} disabled={isWorking} onChange={(event) => setPin(event.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
