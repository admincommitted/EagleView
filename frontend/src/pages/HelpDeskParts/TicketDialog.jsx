// One ticket: what it is about, its files, everything that happened on it, and the buttons this user may press -
// write on it, take it, give it to someone, move it on, close it or open it again.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FileText, Hand, MessageSquare, Paperclip, ShoppingCart, UserCheck, X } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Field, FileButton, Modal, SelectBox, Textarea } from '@/components/ui';
import { helpdeskApi } from './helpdeskApi';
import { PRIORITY_OPTIONS, STATUS_TEXT, ageText, categoryOptions, dayAndTime, isImage, lateText, moveLabel, noteNeededFor, priorityBadge, priorityText, statusBadge } from './helpdeskText';

// the colour of the cart beside a purchase, by how far it has come
const PURCHASE_TONE = { REQUESTED: 'tw:text-warning', ORDERED: 'tw:text-primary', RECEIVED: 'tw:text-success', NOT_APPROVED: 'tw:text-destructive', CANCELLED: 'tw:text-destructive' };

const MOVE_VARIANT = { IN_PROGRESS: 'warning', WAITING: 'outline', RESOLVED: 'success', CLOSED: 'default', OPEN: 'destructive' };

function Fact({ label, children }) {
  return (
    <div className="tw:min-w-0">
      <div className="tw:text-[10px] tw:font-semibold tw:uppercase tw:text-muted-foreground">{label}</div>
      <div className="tw:break-words tw:text-entry tw:normal-case tw:text-foreground">{children || '-'}</div>
    </div>
  );
}

// Who raised the ticket, where he sits and how to reach him. Sent only to the people who work on the ticket.
function RaisedBy({ person }) {
  if (!person) return null;
  return (
    <div className="tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-2.5 tw:py-1.5">
      <div className="tw:text-[10px] tw:font-semibold tw:uppercase tw:text-muted-foreground">Raised by</div>
      <div className="tw:text-entry tw:font-bold tw:text-foreground">
        {person.name || '-'}{person.designation && <span className="tw:font-normal tw:normal-case tw:text-muted-foreground"> - {person.designation}</span>}
      </div>
      <div className="tw:mt-1 tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-1.5">
        <Fact label="Seat No.">{person.seatNo}</Fact>
        <Fact label="Mobile">{person.mobile && <a href={`tel:${person.mobile.replace(/[^+\d]/g, '')}`} className="tw:text-primary">{person.mobile}</a>}</Fact>
        <Fact label="Department">{[person.department, person.branch].filter(Boolean).join(' - ')}</Fact>
        <Fact label="Email">{person.email && <a href={`mailto:${person.email}`} className="tw:text-primary">{person.email}</a>}</Fact>
      </div>
    </div>
  );
}

// The machine the ticket is for: what it is, where it stands and its network details (IP address, computer name ...).
function Machine({ tag, machine }) {
  // an asset with none of these filled (a chair, say) adds nothing to the Asset line above
  if (!machine || !(machine.lines.length || machine.brand || machine.serialNo || machine.location)) return null;
  return (
    <div className="tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-2.5 tw:py-1.5">
      <div className="tw:text-[10px] tw:font-semibold tw:uppercase tw:text-muted-foreground">Asset details</div>
      <div className="tw:text-entry tw:font-bold tw:text-foreground">{tag || machine.name}</div>
      <div className="tw:mt-1 tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-1.5">
        {machine.lines.map((line) => <Fact key={line.key} label={line.label}>{line.value}</Fact>)}
        {machine.brand && <Fact label="Brand / Model">{machine.brand}</Fact>}
        {machine.serialNo && <Fact label="Serial No.">{machine.serialNo}</Fact>}
        {machine.location && <Fact label="Location">{machine.location}</Fact>}
      </div>
    </div>
  );
}

// one line of the ticket's record
function eventLine(event) {
  if (event.kind === 'CREATED') return 'raised the ticket';
  if (event.kind === 'COMMENT') return 'wrote';
  if (event.kind === 'ASSIGNED') return '';
  if (event.kind === 'CHANGED') return 'changed the ticket';
  if (event.kind === 'PURCHASE') return 'raised a purchase request for this ticket';
  if (event.kind === 'STATUS') return `set it to ${STATUS_TEXT[event.toStatus] || event.toStatus}`;
  return event.kind;
}

function Record({ events }) {
  return (
    <ol className="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-2 tw:p-0">
      {events.map((event) => (
        <li key={event.id} className="tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-2.5 tw:py-1.5">
          <div className="tw:flex tw:flex-wrap tw:items-baseline tw:justify-between tw:gap-x-3 tw:text-[11px] tw:normal-case">
            <span><b>{event.byName || 'Someone'}</b> {eventLine(event)}</span>
            <span className="tw:text-muted-foreground">{dayAndTime(event.createdAt)}</span>
          </div>
          {event.text && event.kind !== 'CREATED' && <div className="tw:whitespace-pre-wrap tw:break-words tw:text-entry tw:normal-case">{event.text}</div>}
        </li>
      ))}
    </ol>
  );
}

// the files of the ticket; the one who added a file (and the incharge) gets a cross to take it off again
function Files({ files, busy, onRemove }) {
  if (!files.length) return null;
  return (
    <div className="tw:flex tw:flex-wrap tw:gap-2">
      {files.map((file) => (
        <span key={file.id} className="tw:relative tw:flex tw:items-center tw:rounded-sm tw:border tw:border-border tw:bg-background tw:p-1">
          <a href={file.url} target="_blank" rel="noreferrer" title={`${file.name || 'File'} - added by ${file.byName || ''}`} className="tw:flex tw:items-center tw:gap-1 tw:text-[11px] tw:normal-case tw:text-primary">
            {isImage(file.url) ? <img src={file.url} alt={file.name || 'Photo'} className="tw:size-[72px] tw:rounded-sm tw:object-cover" /> : <><FileText className="tw:size-4" /> {file.name || 'File'}</>}
          </a>
          {file.mayRemove && (
            <button type="button" disabled={busy} title={`Remove ${file.name || 'the file'}`} aria-label={`Remove ${file.name || 'the file'}`} onClick={() => onRemove(file)}
              className="tw:absolute tw:-top-1.5 tw:-right-1.5 tw:flex tw:size-4 tw:items-center tw:justify-center tw:rounded-full tw:border tw:border-border tw:bg-card tw:text-muted-foreground tw:hover:text-destructive">
              <X className="tw:size-3" />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

export default function TicketDialog({ ticketId, categories, onClose, onChanged }) {
  const [ticket, setTicket] = useState(null);
  const [note, setNote] = useState('');
  const [files, setFiles] = useState([]);
  const [giveTo, setGiveTo] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    helpdeskApi.ticket(ticketId).then(setTicket).catch((error) => { toast.error(errorMessage(error) || 'Could not open the ticket'); onClose(); });
  }, [ticketId]);

  // every action answers with the ticket as it is now
  const run = async (work, done) => {
    setBusy(true);
    try {
      setTicket(await work());
      setNote('');
      setFiles([]);
      setGiveTo('');
      if (done) toast.success(done);
      onChanged();
    } catch (error) {
      toast.error(errorMessage(error) || 'Could not save');
    }
    setBusy(false);
  };
  const comment = () => {
    if (!note.trim() && !files.length) { toast.error('Write a comment or add a file'); return; }
    run(() => helpdeskApi.comment(ticket.id, note.trim(), files), 'Comment added');
  };
  const move = (status) => {
    const needed = noteNeededFor(ticket, status);
    if (needed && !note.trim()) { toast.error(`${needed} - in the box above the buttons`); return; }
    run(() => helpdeskApi.setStatus(ticket.id, status, note.trim()), `${ticket.ticketNo}: ${STATUS_TEXT[status]}`);
  };

  const removeFile = (file) => {
    if (!window.confirm(`Remove ${file.name || 'this file'} from the ticket? It can not be brought back.`)) return;
    run(() => helpdeskApi.removeFile(ticket.id, file.id), 'File removed');
  };

  if (!ticket) return <Modal open title="Ticket" width={520} onClose={onClose}><p className="tw:m-0 tw:py-6 tw:text-center tw:text-muted-foreground">Opening the ticket...</p></Modal>;
  const { actions } = ticket;
  const canAct = actions.comment || actions.moves.length > 0 || actions.take || actions.assign;

  return (
    <Modal open width={900} closeOnOutside={false} focusFirst={false} onClose={onClose}
      title={<>{ticket.ticketNo} <Badge variant={statusBadge(ticket.status)}>{STATUS_TEXT[ticket.status]}</Badge> <Badge variant={priorityBadge(ticket.priority)}>{priorityText(ticket.priority)}</Badge></>}
      description={`${ticket.type} / ${ticket.categoryName || 'No category'} - raised by ${ticket.createdByName || '-'} on ${dayAndTime(ticket.createdAt)}`}>
      <div className="tw:grid tw:grid-cols-1 tw:gap-4 tw:md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="tw:flex tw:flex-col tw:gap-3">
          <div>
            <div className="tw:text-[15px] tw:font-bold tw:text-foreground">{ticket.subject}</div>
            {ticket.description && <p className="tw:m-0 tw:mt-1 tw:whitespace-pre-wrap tw:break-words tw:text-entry tw:normal-case">{ticket.description}</p>}
          </div>
          <div className="tw:grid tw:grid-cols-2 tw:gap-x-3 tw:gap-y-2">
            <Fact label="Given to">{ticket.assignedToName || 'Nobody yet'}</Fact>
            <Fact label="Waiting since">
              {['RESOLVED', 'CLOSED'].includes(ticket.status) ? '-' : ageText(ticket.ageDays)}
              {ticket.overdueHours > 0 && <Badge variant="danger" className="tw:ml-1.5">Late by {lateText(ticket.overdueHours)}</Badge>}
            </Fact>
            <Fact label="Branch">{ticket.branch}</Fact>
            <Fact label="Department">{ticket.department}</Fact>
            <Fact label="Asset">{ticket.assetTag}</Fact>
            <Fact label="Opened again">{ticket.reopenCount ? `${ticket.reopenCount} time(s)` : 'No'}</Fact>
          </div>
          <RaisedBy person={ticket.raisedBy} />
          <Machine tag={ticket.assetTag} machine={ticket.machine} />
          {ticket.resolution && (
            <div className="tw:rounded-sm tw:border tw:border-success/30 tw:bg-success/5 tw:px-2.5 tw:py-1.5">
              <div className="tw:text-[10px] tw:font-semibold tw:uppercase tw:text-success">What was done</div>
              <div className="tw:whitespace-pre-wrap tw:break-words tw:text-entry tw:normal-case">{ticket.resolution}</div>
            </div>
          )}
          <Files files={ticket.files} busy={busy} onRemove={removeFile} />
          {(ticket.purchases.length > 0 || actions.purchase) && (
            <div className="tw:flex tw:flex-col tw:gap-1.5 tw:border-t tw:border-border tw:pt-2">
              <div className="tw:text-[10px] tw:font-semibold tw:uppercase tw:text-muted-foreground">Purchase for this ticket</div>
              {/* everyone reads how far the purchase has come; the PO itself is sent only to those who may see purchase orders */}
              {ticket.purchases.map((purchase, index) => (
                <div key={purchase.poId || index} className="tw:flex tw:flex-col tw:gap-0.5 tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-2 tw:py-1.5">
                  <div className="tw:flex tw:items-center tw:gap-1.5 tw:text-entry tw:normal-case">
                    <ShoppingCart className={`tw:size-3.5 ${PURCHASE_TONE[purchase.stage] || 'tw:text-primary'}`} /> {purchase.text}
                  </div>
                  {purchase.poNumber && (
                    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-[11px] tw:normal-case tw:text-muted-foreground">
                      <a href={`/po-view/${purchase.poId}`} title="Open the purchase order" className="tw:font-bold tw:text-primary">{purchase.poNumber}</a>
                      <Badge variant={purchase.status === 'Approved' ? 'success' : purchase.status === 'Rejected' || purchase.status === 'Deleted' ? 'danger' : 'warning'}>{purchase.status}</Badge>
                      made by {purchase.byName || '-'}
                    </div>
                  )}
                </div>
              ))}
              {actions.purchase && (
                <Button className="tw:self-start" disabled={busy} title="Opens Purchase Management with this ticket's details filled in. Only shown to those who may make purchase orders" onClick={() => navigate(`/purchase-management?ticket=${ticket.id}`)}>
                  <ShoppingCart /> Raise Purchase Order
                </Button>
              )}
            </div>
          )}
          {actions.change && (
            <div className="tw:grid tw:grid-cols-2 tw:gap-3 tw:border-t tw:border-border tw:pt-2">
              <Field label="Priority" layout="col">
                <SelectBox options={PRIORITY_OPTIONS} value={ticket.priority} disabled={busy} onValueChange={(value) => value && value !== ticket.priority && run(() => helpdeskApi.change(ticket.id, { priority: value }), 'Priority changed')} />
              </Field>
              <Field label="Category" layout="col" hint="Moving it tells the team of the new category">
                <SelectBox options={categoryOptions(categories, '', ticket.categoryId).map((option) => ({ ...option, label: `${(categories.find((one) => String(one.id) === option.value) || {}).type} / ${option.label}` }))}
                  value={String(ticket.categoryId || '')} disabled={busy} onValueChange={(value) => value && value !== String(ticket.categoryId) && run(() => helpdeskApi.change(ticket.id, { categoryId: value }), 'Category changed')} />
              </Field>
            </div>
          )}
        </div>

        <div className="tw:flex tw:min-w-0 tw:flex-col tw:gap-2">
          <div className="tw:text-[11px] tw:font-semibold tw:uppercase tw:text-muted-foreground">Record of the ticket</div>
          <div className="tw:max-h-[300px] tw:overflow-y-auto tw:pr-1"><Record events={ticket.events} /></div>

          {canAct ? (
            <div className="tw:flex tw:flex-col tw:gap-2 tw:border-t tw:border-border tw:pt-2">
              {(actions.comment || actions.moves.length > 0) && (
                <Textarea className="tw:min-h-[64px]" value={note} onChange={(event) => setNote(event.target.value.toUpperCase())}
                  placeholder="Write here: a comment, what was done, what it is waiting for, or why it is opened again" />
              )}
              {actions.comment && (
                <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
                  <Button disabled={busy} onClick={comment}><MessageSquare /> Add Comment</Button>
                  <FileButton accept="image/*,application/pdf" multiple disabled={busy} onFiles={(picked) => setFiles([...files, ...picked].slice(0, 6))}><Paperclip /> Add file</FileButton>
                  {files.map((file, index) => (
                    <span key={`${file.name}-${index}`} className="tw:flex tw:items-center tw:gap-1 tw:rounded-sm tw:border tw:border-border tw:px-1.5 tw:py-0.5 tw:text-[11px] tw:normal-case">
                      {file.name}
                      <button type="button" aria-label={`Remove ${file.name}`} className="tw:text-muted-foreground tw:hover:text-destructive" onClick={() => setFiles(files.filter((one, at) => at !== index))}><X className="tw:size-3" /></button>
                    </span>
                  ))}
                </div>
              )}
              {(actions.take || actions.moves.length > 0) && (
                <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
                  {actions.take && <Button variant="default" disabled={busy} onClick={() => run(() => helpdeskApi.assign(ticket.id), 'The ticket is with you now')}><Hand /> Take this ticket</Button>}
                  {actions.moves.map((status) => (
                    <Button key={status} variant={MOVE_VARIANT[status] || 'outline'} disabled={busy} onClick={() => move(status)}>{moveLabel(ticket, status)}</Button>
                  ))}
                </div>
              )}
              {actions.assign && ticket.assignable.length > 0 && (
                <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-2">
                  <Field label="Give to" layout="col" className="tw:min-w-[200px] tw:flex-1">
                    <SelectBox options={ticket.assignable.filter((user) => user.id !== ticket.assignedToId).map((user) => ({ value: String(user.id), label: user.name }))} value={giveTo} onValueChange={setGiveTo} placeholder="Choose a person..." />
                  </Field>
                  <Button disabled={busy || !giveTo} onClick={() => run(() => helpdeskApi.assign(ticket.id, giveTo), 'Ticket given')}><UserCheck /> Give</Button>
                </div>
              )}
            </div>
          ) : (
            <p className="tw:m-0 tw:border-t tw:border-border tw:pt-2 tw:text-[11px] tw:normal-case tw:text-muted-foreground">You can read this ticket; there is nothing for you to do on it.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
