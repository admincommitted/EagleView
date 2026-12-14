import { useEffect, useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { Button, DataTable, Field, Input, Modal } from '@/components/ui';
import { getParties } from '@/utils/partiesCache';
import { IEC_SEARCH_MIN, IEC_SEARCH_TOO_SHORT, iecSearchRows } from '../../../../utils/exportSchemeParts';

// iCAFFE's "Search" window of an EOU Detail row, opened with F7 on IEC Code: "Find By : IEC Code", and under it the
// exporters whose IEC begins with what is typed - Sr No. (the branch), IEC, Shipper Name. Clicking a line puts its
// IEC and branch number in the row. iCAFFE asks its server at every key; here the Party Master is read once, when
// the window opens, and the list follows the typing.
const COLUMNS = [
  { key: 'pick', header: '', align: 'center', width: 40, cell: () => <CheckCircle className="tw:inline tw:size-3.5 tw:text-success" /> },
  { key: 'branchSrNo', header: 'SR NO.', align: 'center', width: 70 },
  { key: 'iecCode', header: 'IEC', width: 120, className: 'tw:font-semibold' },
  { key: 'name', header: 'SHIPPER NAME', className: 'tw:whitespace-normal' },
];

export default function IecSearchWindow({ open, startText, onPick, onClose }) {
  const [text, setText] = useState('');
  const [parties, setParties] = useState(null); // null while the Party Master is being read
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let isCurrent = true;
    setText(startText || '');
    setHasFailed(false);
    getParties()
      .then((list) => { if (isCurrent) setParties(Array.isArray(list) ? list : []); })
      .catch(() => { if (isCurrent) { setParties([]); setHasFailed(true); } });
    return () => { isCurrent = false; };
  }, [open, startText]);

  const { rows, isMore } = iecSearchRows(parties, text);
  const emptyText = (() => {
    if (String(text).trim().length < IEC_SEARCH_MIN) return IEC_SEARCH_TOO_SHORT;
    if (parties === null) return 'Reading the Party Master...';
    if (hasFailed) return 'The Party Master could not be read - close this window and press F7 again.';
    return 'No exporter in the Party Master has an IEC beginning with this.';
  })();
  // Enter takes the line when the typing has narrowed the list to one
  const pickTheOnlyLine = (event) => {
    if (event.key !== 'Enter' || rows.length !== 1) return;
    event.preventDefault();
    onPick(rows[0]);
  };

  return (
    <Modal open={open} title="Search" width={560} onClose={onClose} footer={<Button onClick={onClose}>CANCEL</Button>}>
      <Field label="Find By : IEC Code" labelWidth="120px">
        <Input data-allow-text="" autoFocus maxLength={10} placeholder="FIRST DIGITS OF THE IEC" value={text} onChange={(event) => setText(event.target.value.toUpperCase())} onKeyDown={pickTheOnlyLine} />
      </Field>
      <DataTable columns={COLUMNS} rows={rows} rowKey="id" onRowClick={onPick} emptyText={emptyText} mobileCards={false} containerClassName="tw:max-h-[320px] tw:rounded-sm tw:border tw:border-border" />
      {isMore && <p className="tw:m-0 tw:pt-1 tw:text-[11px] tw:text-muted-foreground">Only the first {rows.length} are shown - type more of the IEC.</p>}
    </Modal>
  );
}
