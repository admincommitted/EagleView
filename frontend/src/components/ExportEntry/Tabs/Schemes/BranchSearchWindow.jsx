import { useEffect, useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { Button, DataTable, Modal } from '@/components/ui';
import { getParties } from '@/utils/partiesCache';
import { exporterBranchRows } from '../../../../utils/exportSchemeParts';

// iCAFFE's window behind F7 on Branch Sr No of an EOU Detail row: the addresses of the job's exporter, one line for
// every branch. Clicking a line (or Enter when there is just one) puts that Sr No in the row; nothing else changes.
const COLUMNS = [
  { key: 'pick', header: '', align: 'center', width: 40, cell: () => <CheckCircle className="tw:inline tw:size-3.5 tw:text-success" /> },
  { key: 'branchSrNo', header: 'SR NO.', align: 'center', width: 60, className: 'tw:font-semibold' },
  { key: 'street1', header: 'STREET 1', className: 'tw:whitespace-normal' },
  { key: 'street2', header: 'STREET 2', className: 'tw:whitespace-normal' },
  { key: 'city', header: 'CITY', width: 100 },
  { key: 'state', header: 'STATE', width: 100 },
  { key: 'pin', header: 'PIN', width: 70 },
  { key: 'gstin', header: 'GSTIN', width: 130 },
];

export default function BranchSearchWindow({ open, shipperId, shipperIec, onPick, onClose }) {
  const [parties, setParties] = useState(null); // null while the Party Master is being read
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let isCurrent = true;
    setHasFailed(false);
    getParties()
      .then((list) => { if (isCurrent) setParties(Array.isArray(list) ? list : []); })
      .catch(() => { if (isCurrent) { setParties([]); setHasFailed(true); } });
    return () => { isCurrent = false; };
  }, [open]);

  const rows = exporterBranchRows(parties, { shipperId, shipperIec });
  const emptyText = (() => {
    if (parties === null) return 'Reading the Party Master...';
    if (hasFailed) return 'The Party Master could not be read - close this window and press F7 again.';
    if (!shipperId && !String(shipperIec || '').trim()) return 'Pick the exporter of the job first (Header tab).';
    return 'The exporter of this job has no branch with a Sr No in the Party Master.';
  })();
  const pickTheOnlyLine = (event) => {
    if (event.key !== 'Enter' || rows.length !== 1) return;
    event.preventDefault();
    onPick(rows[0]);
  };

  return (
    <Modal open={open} title="Exporter Address" width={860} onClose={onClose} footer={<Button onClick={onClose}>CANCEL</Button>}>
      <div tabIndex={-1} onKeyDown={pickTheOnlyLine}>
        <DataTable columns={COLUMNS} rows={rows} rowKey="id" onRowClick={onPick} emptyText={emptyText} mobileCards={false} containerClassName="tw:max-h-[320px] tw:rounded-sm tw:border tw:border-border" />
      </div>
    </Modal>
  );
}
