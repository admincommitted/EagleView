import { Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Input, NumberInput } from '@/components/ui';
import { STR_DIRECTORY_EMPTY, isF7 } from '@/utils/f7Lookups';
import { STR_BOXES, STR_CODE_MISSING, claimsStr, isStrRowTyped, rowsOf } from '@/utils/exportSchemeParts';
import { useExportContext } from '../../ExportContext';
import { invOf, itemNoOf } from './schemeUtils';
import { SchemeFootnote, SchemeGrid, SchemeSummary, SummaryNote } from './SchemeParts';

// Scheme > STR, laid out as iCAFFE's "STR Detail" (service tax refund): the items with STR = Y, each with its rows -
// SRNO, Item Code as per STR Dir, Description, Rate. The rows are the item's own (Items > STR opens the same list),
// so what is typed here shows there too. Only the item code goes into the Shipping Bill (ICEGATE STR table).
const INCOMPLETE_ROW = 'tw:bg-warning/10 tw:even:bg-warning/10';
// an item with no row yet shows one empty row to type in
const rowsOfItem = (item) => (rowsOf(item.strRows).length ? rowsOf(item.strRows) : [{}]);
// F7 on the item code, iCAFFE's help key: the STR directory has no entry to list
const strDirectoryHelp = (event) => {
  if (!isF7(event)) return;
  event.preventDefault();
  toast(STR_DIRECTORY_EMPTY, { icon: 'ℹ️', duration: 6000 });
};
const isIncomplete = (line) => !String(line.row.itemCode ?? '').trim() && (isStrRowTyped(line.row) || line.isOnlyRow);

export default function StrTab() {
  const { items, setItems } = useExportContext();
  const lines = (items || []).flatMap((item, index) => (claimsStr(item)
    ? rowsOfItem(item).map((row, position, own) => ({ id: (item.id ?? index) + '-' + position, item, index, row, position, isOnlyRow: own.length === 1 }))
    : []));
  const typedLines = lines.filter((line) => isStrRowTyped(line.row));
  const incomplete = lines.filter(isIncomplete).length;

  const changeRows = (line, work) => setItems((previous) => previous.map((item) => (item.id === line.item.id ? { ...item, strRows: work(rowsOfItem(item)) } : item)));
  const update = (line, key, value) => changeRows(line, (rows) => rows.map((row, position) => (position === line.position ? { ...row, [key]: value } : row)));
  // Insert: one more row for the same item, under this one
  const addRow = (line) => changeRows(line, (rows) => [...rows.slice(0, line.position + 1), {}, ...rows.slice(line.position + 1)]);
  // Remove: the row goes; an item's only row comes back empty
  const removeRow = (line) => changeRows(line, (rows) => rows.filter((row, position) => position !== line.position));

  const cellOf = (box) => function cell(line) {
    const place = 'item ' + invOf(line.item) + '/' + itemNoOf(line.item, line.index);
    if (box.type === 'number') return <NumberInput align="right" aria-label={box.label + ' of ' + place} value={line.row[box.key] ?? ''} onValueChange={(text) => update(line, box.key, text)} />;
    return (
      <Input data-allow-text="" maxLength={box.max} aria-invalid={box.key === 'itemCode' && isIncomplete(line)} aria-label={box.label + ' of ' + place}
        title={box.key === 'itemCode' ? 'F7: the STR directory' : undefined} onKeyDown={box.key === 'itemCode' ? strDirectoryHelp : undefined}
        value={line.row[box.key] ?? ''} onChange={(event) => update(line, box.key, event.target.value.toUpperCase())} />
    );
  };
  const columns = [
    { key: 'invSr', header: 'Inv', align: 'center', width: 'tw:w-[40px]', className: 'tw:font-semibold tw:text-success', cell: (line) => invOf(line.item) },
    { key: 'itemSr', header: 'Itm', align: 'center', width: 'tw:w-[40px]', className: 'tw:font-semibold tw:text-head', cell: (line) => itemNoOf(line.item, line.index) },
    { key: 'srno', header: 'SRNO', align: 'center', width: 'tw:w-[56px]', cell: (line) => line.position + 1 },
    ...STR_BOXES.map((box) => ({ key: box.key, header: box.label + (box.optional ? '' : ' *'), width: box.width, cell: cellOf(box) })),
    {
      key: 'actions', header: '', align: 'center', width: 'tw:w-[64px]',
      cell: (line) => (
        <span className="tw:inline-flex tw:gap-1">
          <Button size="icon-sm" title="Insert: one more row for this item" aria-label={'Insert a row for item ' + invOf(line.item) + '/' + itemNoOf(line.item, line.index)} onClick={() => addRow(line)}><Plus /></Button>
          <Button size="icon-sm" variant="destructive" title="Remove this row" aria-label={'Remove the row of item ' + invOf(line.item) + '/' + itemNoOf(line.item, line.index)} onClick={() => removeRow(line)}><X /></Button>
        </span>
      ),
    },
  ];

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <SchemeSummary title="STR Detail">
        <span>Rows: <b>{lines.length}</b></span>
        <span>Filled: <b>{typedLines.length}</b></span>
        {incomplete > 0 && <SummaryNote tone="warn">{incomplete} row(s) without the item code - Validate Job stops the job for them</SummaryNote>}
      </SchemeSummary>

      <SchemeGrid
        className="tw:min-w-[820px]"
        columns={columns}
        rows={lines}
        rowKey={(line) => line.id}
        rowClassName={(line) => isIncomplete(line) && INCOMPLETE_ROW}
        rowTitle={(line) => (isIncomplete(line) ? STR_CODE_MISSING : '')}
        emptyText="No item has STR = Y."
      />

      <SchemeFootnote>
        Only for items that claim a service tax refund (STR = Y on the Items tab). Every row needs its Item Code as per the STR directory; Description and Rate stay with the job and are not sent to ICEGATE.
      </SchemeFootnote>
    </div>
  );
}
