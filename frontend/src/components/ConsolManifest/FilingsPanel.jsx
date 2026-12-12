// The files made from a manifest (or a CSN) and what customs answered to each. A file is kept as it was made: Download
// gives that very file again. "Read reply" takes the reply file customs sent for it.
import { Download, FileCheck, RefreshCw, Send } from 'lucide-react';
import { Badge, Button, DataTable, FileButton } from '@/components/ui';
import { FILE_KIND, RESULT, whenText } from './manifestConfig';

// where a refusal belongs: a CGM reply names the HAWB, a CSN reply the BL line and the object
const placeOf = (error) => (error.where ? `${error.where}: ` : error.hawbNo ? `HAWB ${error.hawbNo}: ` : error.where === '' ? '' : 'MAWB: ');

const replyText = (filing) => {
  if (filing.result === 'WAITING') return <span className="tw:text-muted-foreground">No reply read yet</span>;
  const errors = filing.replyErrors || [];
  if (!errors.length) return <span className="tw:text-success">Taken by customs{filing.replyAt ? ` · ${whenText(filing.replyAt)}` : ''}</span>;
  return (
    <div className="tw:flex tw:flex-col tw:gap-0.5">
      {errors.map((error, index) => (
        <span key={index} className={error.code === '036' ? 'tw:text-warning' : 'tw:text-destructive'}>
          {placeOf(error)}{error.code} {error.text}
        </span>
      ))}
    </div>
  );
};

// a file that went straight to ICEGATE: when, by whom, under which ICEGATE ID, and what ICEGATE said last
const sentText = (filing) => [
  `Sent ${whenText(filing.sentAt)} by ${filing.sentBy || '-'} as ${filing.sentAs || '-'}`,
  filing.uniqueId && `ICEGATE id ${filing.uniqueId}`,
  filing.icegateStatus,
].filter(Boolean).join(' · ');

// fileLabel / accept / kindNames let another filing screen (the SCMTR CSN) use this same table for its .json files.
// onSend / onFetchReply (CSN only) add the way straight to ICEGATE: Send for a file still waiting, then Get reply.
export default function FilingsPanel({ filings, busy, onDownload, onReply, onSend, onFetchReply, fileLabel = '.cgm', accept = '.ack,.txt,.cgm', kindNames = FILE_KIND }) {
  const columns = [
    { key: 'createdAt', header: 'Made', width: 130, className: 'tw:whitespace-nowrap', cell: (filing) => whenText(filing.createdAt) },
    { key: 'kind', header: 'Kind', width: 96, className: 'tw:font-bold', cell: (filing) => `${filing.kind} - ${kindNames[filing.kind] || ''}` },
    { key: 'fileName', header: 'File', className: 'tw:break-all', cell: (filing) => (
      <>
        {filing.fileName || '-'}
        {filing.sentAt && <div className="tw:text-[11px] tw:break-normal tw:text-muted-foreground">{sentText(filing)}</div>}
      </>
    ) },
    { key: 'madeBy', header: 'By', width: 80 },
    { key: 'result', header: 'Result', width: 120, cell: (filing) => { const result = RESULT[filing.result] || RESULT.WAITING; return <Badge variant={result.variant}>{result.label}</Badge>; } },
    { key: 'reply', header: 'Reply from customs', className: 'tw:whitespace-normal', cell: replyText },
    { key: 'act', header: '', width: onSend ? 330 : 190, align: 'right', cell: (filing) => (
      <span className="tw:inline-flex tw:flex-wrap tw:justify-end tw:gap-1.5">
        {onSend && filing.result === 'WAITING' && !filing.uniqueId && (
          <Button variant="success" disabled={busy} title="Signs the file with the DSC token and uploads it to ICEGATE" onClick={() => onSend(filing)}><Send /> Send to ICEGATE</Button>
        )}
        {onFetchReply && filing.uniqueId && (
          <Button variant="success" disabled={busy} title="Asks ICEGATE what customs answered to this file" onClick={() => onFetchReply(filing)}><RefreshCw /> Get reply</Button>
        )}
        <Button disabled={busy} title="The file as it was made" onClick={() => onDownload(filing)}><Download /> {fileLabel}</Button>
        <FileButton disabled={busy} accept={accept} title="Pick the reply customs sent for this file" onFiles={(files) => files[0] && onReply(filing, files[0])}>
          <FileCheck /> Read reply
        </FileButton>
      </span>
    ) },
  ];
  return (
    <DataTable
      columns={columns}
      rows={filings}
      stickyHeader={false}
      mobileCards={false}
      emptyText="No file made yet."
      containerClassName="tw:rounded-md tw:border tw:border-border"
    />
  );
}
