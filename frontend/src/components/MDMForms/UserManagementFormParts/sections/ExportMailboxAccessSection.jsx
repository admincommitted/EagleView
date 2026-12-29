// User Management > "Export mailboxes": which office mailboxes this user may read in Customs > Export > AI Read
// Documents > From the mailbox. The mailboxes themselves (and their passwords) are added in Settings > Email. An
// admin reads every mailbox; any other user reads only the ones ticked here - none when none is ticked.
// A tick is saved at once: it does not wait for the Save button of the user.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Inbox } from 'lucide-react';
import { Checkbox, Section } from '@/components/ui';
import axiosInstance, { errorMessage } from '@/services/axiosInstance';

const isAdmin = (user) => String(user?.role || '').toLowerCase() === 'admin';

export default function ExportMailboxAccessSection({ ctx }) {
  const { selectedUser } = ctx;
  const userId = selectedUser?.id;
  const [mailboxes, setMailboxes] = useState([]);
  const [given, setGiven] = useState([]);
  const [state, setState] = useState('idle');

  useEffect(() => {
    if (!userId) return undefined;
    let isCurrent = true;
    setState('loading');
    axiosInstance.get('/export-mail/access', { params: { userId } })
      .then(({ data }) => {
        if (!isCurrent) return;
        setMailboxes(Array.isArray(data?.mailboxes) ? data.mailboxes : []);
        setGiven(Array.isArray(data?.given) ? data.given : []);
        setState('ready');
      })
      .catch(() => { if (isCurrent) setState('failed'); });
    return () => { isCurrent = false; };
  }, [userId]);

  const tick = async (mailbox, checked) => {
    const before = given;
    const next = checked ? [...new Set([...given, mailbox.id])] : given.filter((key) => key !== mailbox.id);
    setGiven(next);
    try {
      await axiosInstance.put('/export-mail/access', { userId, mailboxes: next });
      toast.success(`${mailbox.email} ${checked ? 'given to' : 'taken from'} ${selectedUser.username}`);
    } catch (error) {
      setGiven(before);
      toast.error(`Not saved: ${errorMessage(error)}`);
    }
  };

  return (
    <Section title={<span className="tw:flex tw:items-center tw:gap-1.5"><Inbox className="tw:size-3.5" /> Export mailboxes</span>}>
      {!userId && <p className="tw:m-0 tw:text-entry tw:text-muted-foreground">Save the user first, then choose the mailboxes.</p>}
      {userId && state === 'loading' && <p className="tw:m-0 tw:text-entry tw:text-muted-foreground">Reading the mailboxes...</p>}
      {userId && state === 'failed' && <p className="tw:m-0 tw:text-entry tw:text-destructive">The mailboxes could not be read.</p>}
      {userId && state === 'ready' && (
        <div className="tw:flex tw:flex-col tw:gap-1.5">
          {isAdmin(selectedUser) && <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">An admin reads every mailbox, ticked or not.</p>}
          {mailboxes.length === 0 && <p className="tw:m-0 tw:text-entry tw:text-muted-foreground">No mailbox yet. Add one in Settings &gt; Email &gt; Mailboxes for export documents.</p>}
          <div className="tw:flex tw:flex-wrap tw:gap-2">
            {mailboxes.map((mailbox) => (
              <label key={mailbox.id} className="tw:m-0 tw:flex tw:cursor-pointer tw:items-center tw:gap-2 tw:rounded-sm tw:border tw:border-input tw:bg-background tw:px-2 tw:py-1.5">
                <Checkbox checked={given.includes(mailbox.id)} onCheckedChange={(checked) => tick(mailbox, checked === true)} />
                <span className="tw:text-[11px] tw:font-semibold tw:normal-case">{mailbox.email}</span>
                {String(mailbox.id).startsWith('p') && <span className="tw:text-[10px] tw:text-muted-foreground">ICEGATE profile mailbox</span>}
              </label>
            ))}
          </div>
          {!isAdmin(selectedUser) && mailboxes.length > 0 && given.length === 0 && <p className="tw:m-0 tw:text-[11px] tw:text-amber-700">Nothing ticked: this user sees no mail in AI Read Documents.</p>}
        </div>
      )}
    </Section>
  );
}
