import { useEffect, useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { Button, DataTable, Field, Input, Modal } from '@/components/ui';

// The help window behind F7 on a box, as iCAFFE's Shipping Bill screen opens it: a list, and the line clicked is
// taken. With `findLabel` the window has iCAFFE's "Find By" box over the list and the list follows the typing.
// Enter takes the line when there is just one. `rows` need an `id`; null shows `readingText` (a list still being read).
// A long list shows its first `limit` lines and says so: typing in the Find By box brings the others.
const PICK_COLUMN = { key: 'pick', header: '', align: 'center', width: 40, cell: () => <CheckCircle className="tw:inline tw:size-3.5 tw:text-success" /> };

export default function LookupWindow({
  open, title, columns, rows, onPick, onClose, emptyText = 'Nothing to pick from.', readingText = 'Reading...', findLabel, startText = '', matches, width = 760, limit = 300,
}) {
  const [text, setText] = useState('');
  useEffect(() => { if (open) setText(startText || ''); }, [open, startText]);

  const typed = text.trim();
  const list = Array.isArray(rows) ? rows : [];
  const found = findLabel && matches && typed ? list.filter((row) => matches(row, typed)) : list;
  const shown = found.slice(0, limit);
  const pickTheOnlyLine = (event) => {
    if (event.key !== 'Enter' || shown.length !== 1) return;
    event.preventDefault();
    onPick(shown[0]);
  };

  return (
    <Modal open={open} title={title} width={width} onClose={onClose} footer={<Button onClick={onClose}>CANCEL</Button>}>
      {findLabel && (
        <Field label={findLabel} labelWidth="130px">
          <Input data-allow-text="" autoFocus value={text} onChange={(event) => setText(event.target.value.toUpperCase())} onKeyDown={pickTheOnlyLine} />
        </Field>
      )}
      <div tabIndex={-1} onKeyDown={pickTheOnlyLine}>
        <DataTable columns={[PICK_COLUMN, ...columns]} rows={shown} rowKey="id" onRowClick={onPick} emptyText={rows === null ? readingText : emptyText} mobileCards={false}
          containerClassName="tw:max-h-[320px] tw:rounded-sm tw:border tw:border-border" />
      </div>
      {found.length > shown.length && <p className="tw:m-0 tw:pt-1 tw:text-[11px] tw:text-muted-foreground">Only the first {shown.length} of {found.length} are shown - type more in the box above.</p>}
    </Modal>
  );
}

// the columns of an address list, as iCAFFE heads them
export const ADDRESS_COLUMNS = [
  { key: 'branchSrNo', header: 'SR NO.', align: 'center', width: 60 },
  { key: 'address1', header: 'ADDRESS1', className: 'tw:whitespace-normal' },
  { key: 'address2', header: 'ADDRESS2', className: 'tw:whitespace-normal' },
  { key: 'city', header: 'CITY', width: 110 },
  { key: 'state', header: 'STATE', width: 110 },
  { key: 'country', header: 'COUNTRY', width: 70 },
  { key: 'pinCode', header: 'PINCODE', width: 80 },
];
