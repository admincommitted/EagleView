// Airline messages: the kept copy of every file sent to the airline (XFWB, XFHL, XFZB, XFFM) and of every status file
// the airline sent back. With an AWB number the window shows that AWB's messages; without one, the newest of all AWBs
// (Track Shipments). VIEW opens the file exactly as it was sent or received - also after the AWB was changed.
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Download, Eye, RefreshCw } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, DataTable, Modal, SelectBox } from '@/components/ui';
import { freightApi } from './freightApi';

const DIRECTION_OPTIONS = [
  { value: 'ALL', label: 'Sent and received' },
  { value: 'OUT', label: 'Sent to the airline' },
  { value: 'IN', label: 'Received from the airline' },
];
const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All results' },
  { value: 'FAILED', label: 'Not sent (failed)' },
  { value: 'NOT_READ', label: 'Received but not read' },
];
const RESULT = {
  SENT: { label: 'SENT', variant: 'success' },
  FAILED: { label: 'NOT SENT', variant: 'danger' },
  READ: { label: 'READ', variant: 'success' },
  NOT_READ: { label: 'NOT READ', variant: 'warning' },
};

const whenText = (value) => {
  const when = new Date(value);
  return Number.isNaN(when.getTime()) ? String(value || '-') : when.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

function saveAsFile(message) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([message.content || ''], { type: 'text/plain' }));
  link.download = message.fileName || `airline_message_${message.id}.txt`;
  link.click();
  URL.revokeObjectURL(link.href);
}

const listColumns = (showAwb, onView) => [
  { key: 'createdAt', header: 'Date', className: 'tw:whitespace-nowrap', cell: (message) => whenText(message.createdAt) },
  { key: 'direction', header: 'Way', cell: (message) => <Badge variant={message.direction === 'OUT' ? 'info' : 'neutral'}>{message.direction === 'OUT' ? 'SENT' : 'RECEIVED'}</Badge> },
  { key: 'messageType', header: 'Message', className: 'tw:font-bold' },
  ...(showAwb ? [{ key: 'awbNumber', header: 'AWB', className: 'tw:whitespace-nowrap', cell: (message) => message.awbNumber || '-' }] : []),
  { key: 'hawbNumber', header: 'HAWB', cell: (message) => message.hawbNumber || '-' },
  { key: 'status', header: 'Result', cell: (message) => { const result = RESULT[message.status] || { label: message.status, variant: 'neutral' }; return <Badge variant={result.variant}>{result.label}</Badge>; } },
  { key: 'user', header: 'By', cell: (message) => message.user || (message.direction === 'IN' ? 'Airline' : '-') },
  { key: 'detail', header: 'Details', className: 'tw:whitespace-normal', cell: (message) => <span title={message.fileName || ''}>{message.detail || message.fileName || '-'}</span> },
  { key: 'view', header: 'File', align: 'center', cell: (message) => <Button variant="ghost" size="icon-sm" className="tw:text-primary" title={`View ${message.fileName || 'the file'}`} aria-label="View the file" onClick={() => onView(message)}><Eye /></Button> },
];

// the file itself, in place of the list (one window, so nothing is stacked on the AWB screen)
function FileView({ file, onBack }) {
  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-entry">
        <Button onClick={onBack}><ArrowLeft /> Back to the list</Button>
        <b>{file.messageType}</b>
        <span>{file.fileName || ''}</span>
        <span className="tw:text-muted-foreground">{whenText(file.createdAt)}</span>
        <Button variant="success" className="tw:ml-auto" onClick={() => saveAsFile(file)}><Download /> Download</Button>
      </div>
      {file.detail && <div className="tw:text-entry tw:text-muted-foreground">{file.detail}</div>}
      <pre className="tw:max-h-[60vh] tw:overflow-auto tw:rounded-md tw:border tw:border-border tw:bg-page tw:p-2 tw:text-[11px] tw:leading-snug tw:whitespace-pre-wrap tw:break-all">{file.content || '(the file was empty)'}</pre>
    </div>
  );
}

export default function EdiMessagesModal({ awbNumber, hawbNumber, onClose }) {
  const [messages, setMessages] = useState(null);
  const [direction, setDirection] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [problem, setProblem] = useState('');
  const [file, setFile] = useState(null);

  const load = useCallback(async () => {
    setProblem('');
    try {
      const answer = await freightApi.ediLog({
        ...(awbNumber && { awbNumber }),
        ...(hawbNumber && { hawbNumber }),
        ...(direction !== 'ALL' && { direction }),
        ...(status !== 'ALL' && { status }),
      });
      if (answer?.success === false) throw new Error(answer.error || 'Could not load the messages');
      setMessages(answer?.data || []);
    } catch (error) {
      setProblem(errorMessage(error));
      setMessages([]);
    }
  }, [awbNumber, hawbNumber, direction, status]);
  useEffect(() => { load(); }, [load]);

  const view = async (message) => {
    setProblem('');
    try {
      const answer = await freightApi.ediLogFile(message.id);
      if (answer?.success === false) throw new Error(answer.error || 'Could not open the file');
      setFile(answer.data);
    } catch (error) {
      setProblem(errorMessage(error));
    }
  };

  const of = hawbNumber ? `HAWB ${hawbNumber}` : awbNumber ? `AWB ${awbNumber}` : '';
  return (
    <Modal open onClose={onClose} title={`Airline messages${of ? ` - ${of}` : ''}`} description="What was sent to the airline and what it sent back" width={980} bodyClassName="tw:max-h-[80vh] tw:overflow-y-auto">
      {file ? <FileView file={file} onBack={() => setFile(null)} /> : (
        <div className="tw:flex tw:flex-col tw:gap-2">
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-entry">
            <SelectBox className="tw:w-[210px]" value={direction} onValueChange={setDirection} options={DIRECTION_OPTIONS} />
            <SelectBox className="tw:w-[190px]" value={status} onValueChange={setStatus} options={STATUS_OPTIONS} />
            <span className="tw:mr-auto tw:text-muted-foreground">{messages ? `${messages.length} message(s), newest first` : 'Loading...'}</span>
            <Button variant="ghost" size="icon" title="Reload" aria-label="Reload" onClick={load}><RefreshCw /></Button>
          </div>
          {problem && <div className="tw:text-entry tw:text-destructive">{problem}</div>}
          <DataTable
            columns={listColumns(!awbNumber || !!hawbNumber, view)}
            rows={messages || []}
            emptyText={messages ? 'No message kept yet. Copies are kept from the day this window was added.' : 'Loading...'}
            className="tw:text-entry"
          />
        </div>
      )}
    </Modal>
  );
}
