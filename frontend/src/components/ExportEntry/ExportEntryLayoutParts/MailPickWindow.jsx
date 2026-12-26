// AI Read Documents > "From the mailbox": the mails of the office mailbox that carry invoice / packing list files.
// Choosing one hands its files and its text to the AI Read Documents window. The mailbox is only read - no mail is
// marked read, moved or deleted.
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, Modal, SelectBox, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { exportEntryApi } from '../exportEntryApi';

const DAY_CHOICES = [{ value: '1', label: 'Today and yesterday' }, { value: '2', label: 'Last 2 days' }, { value: '4', label: 'Last 4 days' }, { value: '7', label: 'Last 7 days' }];

const whenText = (isoDate) => {
  const date = isoDate ? new Date(isoDate) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
};

// a file of the mail as the browser's own File, so it is read exactly like a file the operator adds
const fileOf = (paper) => {
  const bytes = Uint8Array.from(atob(paper.base64 || ''), (character) => character.charCodeAt(0));
  return new File([bytes], paper.name || 'document', { type: paper.type || '' });
};

export default function MailPickWindow({ onPick, onClose }) {
  const [mailboxes, setMailboxes] = useState([]);
  const [mailboxId, setMailboxId] = useState('');
  const [days, setDays] = useState('2');
  const [mails, setMails] = useState([]);
  const [state, setState] = useState('loading');
  const [message, setMessage] = useState('');
  const [openingUid, setOpeningUid] = useState(null);

  const loadMails = async (boxId, dayCount) => {
    if (!boxId) return;
    setState('loading');
    setMessage('');
    try {
      const reply = await exportEntryApi.mailList(boxId, dayCount);
      setMails(Array.isArray(reply?.data) ? reply.data : []);
      setState('ready');
    } catch (error) {
      setMails([]);
      setMessage(errorMessage(error));
      setState('failed');
    }
  };

  useEffect(() => {
    let isOpen = true;
    exportEntryApi.mailboxes()
      .then((reply) => {
        if (!isOpen) return;
        const list = Array.isArray(reply?.data) ? reply.data : [];
        setMailboxes(list);
        if (!list.length) {
          setState('failed');
          setMessage('No mailbox is given to you. An admin adds mailboxes in Settings > Email and gives them to users in User Management > Export mailboxes.');
          return;
        }
        setMailboxId(String(list[0].id));
        loadMails(String(list[0].id), '2');
      })
      .catch((error) => { if (isOpen) { setState('failed'); setMessage(errorMessage(error)); } });
    return () => { isOpen = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the mailboxes are read once, when the window opens

  const openMail = async (mail) => {
    setOpeningUid(mail.uid);
    setMessage('');
    try {
      const reply = await exportEntryApi.mailRead(mailboxId, mail.uid);
      const data = reply?.data || {};
      onPick({ ...data, files: (data.files || []).map(fileOf) });
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setOpeningUid(null);
    }
  };

  return (
    <Modal
      open title="Mails with invoice / packing list" width={980} closeOnOutside={false} onClose={onClose}
      description="The office mailbox is only read here: no mail is marked read, moved or deleted."
      footer={<Button onClick={onClose}>Close</Button>}
    >
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-[12px]">
        <span>Mailbox</span>
        <SelectBox className="tw:w-[260px]" options={mailboxes.map((box) => ({ value: String(box.id), label: box.email }))} value={mailboxId}
          onValueChange={(value) => { setMailboxId(value); loadMails(value, days); }} />
        <SelectBox className="tw:w-[170px]" options={DAY_CHOICES} value={days} onValueChange={(value) => { setDays(value); loadMails(mailboxId, value); }} />
        <Button size="sm" disabled={state === 'loading' || !mailboxId} onClick={() => loadMails(mailboxId, days)}><RefreshCw /> Refresh</Button>
        <span className="tw:ml-auto tw:text-muted-foreground">{state === 'ready' ? `${mails.length} mail(s)` : ''}</span>
      </div>
      {message && <div role="alert" className="tw:rounded tw:border tw:border-destructive/30 tw:bg-destructive/5 tw:px-2.5 tw:py-2 tw:text-[12px] tw:text-destructive">{message}</div>}
      {state === 'loading' && <p className="tw:text-[12px] tw:text-muted-foreground">Reading the mailbox...</p>}
      {state === 'ready' && mails.length === 0 && <p className="tw:text-[12px] tw:text-muted-foreground">No mail with an invoice / packing list file in these days.</p>}
      {mails.length > 0 && (
        <Table className="tw:text-[12px]" containerClassName="tw:max-h-[420px]">
          <TableHeader sticky>
            <TableRow>
              <TableHead className="tw:w-[110px]">Received</TableHead>
              <TableHead className="tw:w-[180px]">From</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead className="tw:w-[250px]">Files</TableHead>
              <TableHead className="tw:w-[80px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {mails.map((mail) => (
              <TableRow key={mail.uid}>
                <TableCell>{whenText(mail.date)}</TableCell>
                <TableCell className="tw:max-w-[180px] tw:truncate" title={mail.fromAddress}>{mail.from}</TableCell>
                <TableCell className="tw:whitespace-normal tw:normal-case">
                  {mail.subject}
                  {mail.hasChecklist && <div className="tw:text-[11px] tw:text-amber-700">A checklist is attached too - this may be a reply about a job already made.</div>}
                </TableCell>
                <TableCell className="tw:whitespace-normal tw:normal-case">{mail.files.join(', ')}</TableCell>
                <TableCell><Button size="sm" variant="default" disabled={openingUid !== null} onClick={() => openMail(mail)}>{openingUid === mail.uid ? 'Opening...' : 'Use'}</Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Modal>
  );
}
