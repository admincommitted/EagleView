// AI Read Documents > "From the mailbox": the mails of the office mailbox that carry invoice / packing list files.
// Choosing one hands its files and its text to the AI Read Documents window, with the replies of its conversation
// that carry no papers (the client often writes the AD code or "hold this invoice" in such a reply): each is a line
// under the mail and can be left out. The mailbox is only read - no mail is marked read, moved or deleted.
import { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, Input, Modal, SelectBox, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui';
import { errorMessage } from '@/services/axiosInstance';
import { exportEntryApi } from '../exportEntryApi';

const DAY_CHOICES = [{ value: '1', label: 'Today and yesterday' }, { value: '2', label: 'Last 2 days' }, { value: '4', label: 'Last 4 days' }, { value: '7', label: 'Last 7 days' }];

const whenText = (isoDate) => {
  const date = isoDate ? new Date(isoDate) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
};

const MAX_MAILS_TOGETHER = 5; // the server reads no more than this in one go

// every word typed must be somewhere in the sender, the subject or a file name
const matches = (mail, search) => {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const text = `${mail.from} ${mail.fromAddress} ${mail.subject} ${mail.files.join(' ')}`.toLowerCase();
  return words.every((word) => text.includes(word));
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
  const [search, setSearch] = useState('');
  const [isOwnOfficeHidden, setIsOwnOfficeHidden] = useState(true);
  const [aloneUids, setAloneUids] = useState(() => new Set());
  // the replies without papers the operator left out, as "<mail uid>:<reply uid>" - a reply is left out of one mail
  const [leftOutReplies, setLeftOutReplies] = useState(() => new Set());
  const isReplyTaken = (mail, reply) => !leftOutReplies.has(`${mail.uid}:${reply.uid}`);
  const setReplyTaken = (mail, reply, isTaken) => setLeftOutReplies((current) => {
    const next = new Set(current);
    if (isTaken) next.delete(`${mail.uid}:${reply.uid}`); else next.add(`${mail.uid}:${reply.uid}`);
    return next;
  });

  // the other mails of the same conversation that carry papers, newest first (the list is already in that order)
  const othersOf = (mail) => (mail.conversation ? mails.filter((other) => other.uid !== mail.uid && other.conversation === mail.conversation).slice(0, MAX_MAILS_TOGETHER - 1) : []);
  const ownOfficeCount = useMemo(() => mails.filter((mail) => mail.isOwnOffice).length, [mails]);
  const shownMails = useMemo(
    () => mails.filter((mail) => (!isOwnOfficeHidden || !mail.isOwnOffice) && matches(mail, search)),
    [mails, isOwnOfficeHidden, search],
  );
  const setAlone = (uid, isAlone) => setAloneUids((current) => {
    const next = new Set(current);
    if (isAlone) next.add(uid); else next.delete(uid);
    return next;
  });

  const loadMails = async (boxId, dayCount, fresh = false) => {
    if (!boxId) return;
    setState('loading');
    setMessage('');
    try {
      const reply = await exportEntryApi.mailList(boxId, dayCount, fresh);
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
      const others = aloneUids.has(mail.uid) ? [] : othersOf(mail).map((other) => other.uid);
      const replies = (mail.replies || []).filter((written) => isReplyTaken(mail, written)).map((written) => written.uid);
      const reply = await exportEntryApi.mailRead(mailboxId, mail.uid, others, replies);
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
        <Button size="sm" disabled={state === 'loading' || !mailboxId} onClick={() => loadMails(mailboxId, days, true)}><RefreshCw /> Refresh</Button>
        <span className="tw:ml-auto tw:text-muted-foreground">{state === 'ready' ? `${shownMails.length} of ${mails.length} mail(s)` : ''}</span>
      </div>
      {mails.length > 0 && (
        <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3 tw:text-[12px]">
          <Input className="tw:w-[320px]" data-keep-case="" placeholder="Search: client, invoice number, file name" value={search} onChange={(event) => setSearch(event.target.value)} />
          <label className="tw:flex tw:items-center tw:gap-1.5">
            <input type="checkbox" checked={isOwnOfficeHidden} onChange={(event) => setIsOwnOfficeHidden(event.target.checked)} />
            Hide the mails written by our own office ({ownOfficeCount})
          </label>
        </div>
      )}
      {message && <div role="alert" className="tw:rounded tw:border tw:border-destructive/30 tw:bg-destructive/5 tw:px-2.5 tw:py-2 tw:text-[12px] tw:text-destructive">{message}</div>}
      {state === 'loading' && <p className="tw:text-[12px] tw:text-muted-foreground">Reading the mailbox...</p>}
      {state === 'ready' && mails.length === 0 && <p className="tw:text-[12px] tw:text-muted-foreground">No mail with an invoice / packing list file in these days.</p>}
      {mails.length > 0 && shownMails.length === 0 && <p className="tw:text-[12px] tw:text-muted-foreground">No mail fits the search. Clear it, or untick "Hide the mails written by our own office".</p>}
      {shownMails.length > 0 && (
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
            {shownMails.map((mail) => (
              <TableRow key={mail.uid}>
                <TableCell>{whenText(mail.date)}</TableCell>
                <TableCell className="tw:max-w-[180px] tw:truncate" title={mail.fromAddress}>{mail.from}</TableCell>
                <TableCell className="tw:whitespace-normal tw:normal-case">
                  {/* one block: on a narrow screen the row is shown as a card and would put these lines side by side */}
                  <div className="tw:min-w-0 tw:flex-1">
                  {mail.subject}
                  {mail.hasChecklist && <div className="tw:text-[11px] tw:text-amber-700">A checklist is attached too - this may be a reply about a job already made.</div>}
                  {othersOf(mail).length > 0 && (
                    <label className="tw:mt-0.5 tw:flex tw:items-center tw:gap-1.5 tw:text-[11px] tw:text-primary">
                      <input type="checkbox" checked={!aloneUids.has(mail.uid)} onChange={(event) => setAlone(mail.uid, !event.target.checked)} />
                      Take it together with {othersOf(mail).length} other mail(s) of this conversation that carry papers
                    </label>
                  )}
                  {(mail.replies || []).map((written) => (
                    <label key={written.uid} className="tw:mt-0.5 tw:flex tw:items-center tw:gap-1.5 tw:text-[11px] tw:text-muted-foreground" title={written.fromAddress}>
                      <input type="checkbox" checked={isReplyTaken(mail, written)} onChange={(event) => setReplyTaken(mail, written, event.target.checked)} />
                      Read also the reply without files of {written.from}, {whenText(written.date)}{written.isOwnOffice ? ' (our own office)' : ''}
                    </label>
                  ))}
                  </div>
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
