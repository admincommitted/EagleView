import { useEffect, useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { Button, DataTable, Input, Modal } from '@/components/ui';
import { licenceSearchRows } from './licenceLines';

// iCAFFE's window behind F7 on Reg No of a licence row: the licences of the job's exporter. Clicking a line (or Enter
// when there is just one) puts its Reg No, Reg Date, Licence No, Licence Date and type in the row.
const COLUMNS = [
  { key: 'pick', header: '', align: 'center', width: 40, cell: () => <CheckCircle className="tw:inline tw:size-3.5 tw:text-success" /> },
  { key: 'regNo', header: 'REGN NO', width: 130, className: 'tw:font-semibold' },
  { key: 'regDate', header: 'REGN DATE', width: 100 },
  { key: 'licNo', header: 'LICENCE NO', width: 130 },
  { key: 'licDt', header: 'LICENCE DATE', width: 100 },
  { key: 'licType', header: 'LIC TYPE', align: 'center', width: 70 },
  { key: 'source', header: 'FROM', className: 'tw:text-muted-foreground' },
];

export default function LicenceSearchWindow({ open, history, licences, exporter, startText, state, onPick, onClose }) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (open) setQuery(startText || '');
  }, [open, startText]);

  const rows = licenceSearchRows(history, licences, query);
  const emptyText = (() => {
    if (!exporter || (!exporter.shipperId && !String(exporter.shipperIec || '').trim())) return 'Pick the exporter of the job first (Header tab).';
    if (state === 'loading') return 'Reading the licences of this exporter...';
    if (state === 'failed') return 'The licences could not be read - close this window and press F7 again.';
    if (String(query).trim()) return 'No licence of this exporter has this Reg No or Licence No.';
    return 'This exporter has no licence on an earlier job and none in the Licence master.';
  })();
  const pickTheOnlyLine = (event) => {
    if (event.key !== 'Enter' || rows.length !== 1) return;
    event.preventDefault();
    onPick(rows[0]);
  };

  return (
    <Modal open={open} title="Licence Details" width={760} onClose={onClose} footer={<Button onClick={onClose}>CANCEL</Button>}>
      <div tabIndex={-1} onKeyDown={pickTheOnlyLine} className="tw:flex tw:flex-col tw:gap-2">
        <Input data-allow-text="" autoFocus placeholder="Reg No or Licence No" value={query} onChange={(event) => setQuery(event.target.value)} />
        <DataTable columns={COLUMNS} rows={rows} rowKey="id" onRowClick={onPick} emptyText={emptyText} mobileCards={false} containerClassName="tw:max-h-[320px] tw:rounded-sm tw:border tw:border-border" />
      </div>
    </Modal>
  );
}
