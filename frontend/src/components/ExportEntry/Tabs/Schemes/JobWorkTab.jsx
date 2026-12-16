import { Plus, X } from 'lucide-react';
import { Button, DateInput, Input, NumberInput } from '@/components/ui';
import { useExportContext } from '../../ExportContext';
import { JOB_WORK_BOXES, isJobWorkRowTyped, isKnownUnit, jobWorkRowProblem, jobWorkRowsFor } from '../../../../utils/exportSchemeParts';
import { SchemeFootnote, SchemeGrid, SchemeSummary, SummaryNote } from './SchemeParts';
import useUnitCodes from './useUnitCodes';

// Scheme > Job Work, laid out as iCAFFE's "Bill of Entry Particulars - JOBWORK": for an item made from goods that
// came in under a job-work notification, the Bill of Entry those goods came on. Every item has a row and may have
// more (+). Notification No is the item's own job-work notification number: typing it here changes it on the item.
// Freight and Insurance are kept with the job as on iCAFFE; the Shipping Bill has no place for them. iCAFFE's
// "Read Excel" is the Scheme tab's own Download Sample / Upload Excel (ExportSchemeTab, schemeExcel.js). Unit must be
// a code of the UQC master, as iCAFFE's "Enter valid Unit Code".
const INCOMPLETE_ROW = 'tw:bg-warning/10 tw:even:bg-warning/10';
const sameItem = (item, index, row) => String(item.invSr || item.invNo || 1) === String(row.invSr) && String(item.itemSr || item.itemNo || index + 1) === String(row.itemSr);

export default function JobWorkTab() {
  const { items, setItems, exportData, setExportData } = useExportContext();
  const unitCodes = useUnitCodes();
  const problemOf = (row) => jobWorkRowProblem(row, unitCodes);
  const rows = jobWorkRowsFor(exportData && exportData.jobWorkRows, items);
  const typedRows = rows.filter(isJobWorkRowTyped);
  const incomplete = typedRows.filter(problemOf).length;

  const change = (work) => setExportData((previous) => ({ ...previous, jobWorkRows: work(jobWorkRowsFor(previous.jobWorkRows, items)) }));
  const update = (row, key, value) => {
    change((list) => list.map((own) => (own.id === row.id ? { ...own, [key]: value } : own)));
    if (key === 'notificationNo') setItems((previous) => previous.map((item, index) => (sameItem(item, index, row) ? { ...item, jobWorkNotificationNo: value } : item)));
  };
  // Insert: one more Bill of Entry for the same item, under its last row
  const addRow = (row) => change((list) => {
    const last = list.reduce((found, own, index) => (own.invSr === row.invSr && own.itemSr === row.itemSr ? index : found), -1);
    const blank = { invSr: row.invSr, itemSr: row.itemSr, notificationNo: row.notificationNo, id: row.id + '-new-' + list.length };
    return [...list.slice(0, last + 1), blank, ...list.slice(last + 1)];
  });
  // Remove: the row goes; an item's only row comes back empty
  const removeRow = (row) => change((list) => list.filter((own) => own.id !== row.id));

  const cellOf = (box) => function cell(row) {
    const isUnit = box.key === 'unit';
    const isMissing = isJobWorkRowTyped(row) && !box.optional && (!String(row[box.key] ?? '').trim() || (isUnit && !isKnownUnit(row.unit, unitCodes)));
    if (box.type === 'date') return <DateInput value={row[box.key] || ''} onValueChange={(ymd) => update(row, box.key, ymd)} wrapperClassName="tw:min-w-[104px]" />;
    if (box.type === 'number') return <NumberInput align="right" value={row[box.key] ?? ''} onValueChange={(text) => update(row, box.key, text)} />;
    return (
      <Input data-allow-text="" maxLength={box.max} aria-invalid={isMissing} aria-label={box.label + ' of item ' + row.invSr + '/' + row.itemSr} value={row[box.key] ?? ''}
        title={isUnit ? 'A unit code of the UQC master (Masters > UQC), such as KGS or NOS' : undefined}
        onChange={(event) => update(row, box.key, box.digits ? event.target.value.replace(/\D/g, '') : event.target.value.toUpperCase())} />
    );
  };
  const columns = [
    { key: 'invSr', header: 'Inv', align: 'center', width: 'tw:w-[40px]', className: 'tw:font-semibold tw:text-success', cell: (row) => row.invSr },
    { key: 'itemSr', header: 'Itm', align: 'center', width: 'tw:w-[40px]', className: 'tw:font-semibold tw:text-head', cell: (row) => row.itemSr },
    ...JOB_WORK_BOXES.map((box) => ({ key: box.key, header: box.label + (box.optional ? '' : ' *'), width: box.width, cell: cellOf(box) })),
    {
      key: 'actions', header: '', align: 'center', width: 'tw:w-[64px]',
      cell: (row) => (
        <span className="tw:inline-flex tw:gap-1">
          {!row.isGone && <Button size="icon-sm" title="Insert: one more Bill of Entry for this item" aria-label={'Insert a row for item ' + row.invSr + '/' + row.itemSr} onClick={() => addRow(row)}><Plus /></Button>}
          <Button size="icon-sm" variant="destructive" title="Remove this row" aria-label={'Remove the row of item ' + row.invSr + '/' + row.itemSr} onClick={() => removeRow(row)}><X /></Button>
        </span>
      ),
    },
  ];

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <SchemeSummary title="Bill of Entry Particulars - JOBWORK">
        <span>Rows: <b>{rows.length}</b></span>
        <span>Filled: <b>{typedRows.length}</b></span>
        {incomplete > 0 && <SummaryNote tone="warn">{incomplete} row(s) incomplete - Validate Job says what is missing</SummaryNote>}
      </SchemeSummary>

      <SchemeGrid
        className="tw:min-w-[1300px]"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        rowClassName={(row) => isJobWorkRowTyped(row) && problemOf(row) && INCOMPLETE_ROW}
        rowTitle={(row) => (isJobWorkRowTyped(row) ? problemOf(row) : '')}
        emptyText="No item in this job yet - add the items first."
      />

      <SchemeFootnote>
        Only for items made under a job-work notification. A row counts once its Bill of Entry is typed; every box with * is then needed, and Unit must be a code of the UQC master. Freight and Insurance stay with the job and are not sent to ICEGATE.
        Download Sample and Upload Excel below fill these rows from a sheet (INV NO + ITEM NO; a second row of an item adds a Bill of Entry).
      </SchemeFootnote>
    </div>
  );
}
