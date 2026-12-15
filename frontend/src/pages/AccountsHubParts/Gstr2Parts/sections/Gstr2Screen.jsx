// GSTR 2 the way iCAFFE has it: the JSON of the GST portal is uploaded, then Search puts what the suppliers filed
// beside the purchase bills of the books - the boxes of the search, Upload / Search / Clear / Print Grid / Print, and
// the grid with its totals.
import { Printer, RotateCcw, Search, Trash2, Upload } from 'lucide-react';
import { FileButton } from '@/components/ui';
import { ActionBar, Badge, Box, Btn, Grid, fmtDate, inr } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { GRID_COLUMNS, SEARCH_BOXES, VARIANCE, periodLabel } from '../gstr2Boxes';

const STATUS_TONE = { Matched: 'ok', Variance: 'warn', 'Not in Books': 'bad', 'Not in GSTR 2': 'brand' };
const money = (value) => (Number(value) ? inr(value) : '');

// a figure column says in small letters above its name which side it is of
const headOf = (column) => (column.group
  ? <span className="tw:inline-block tw:leading-tight"><span className="tw:block tw:text-[9.5px] tw:font-semibold tw:opacity-70">{column.group}</span>{column.label}</span>
  : column.label);
function cellValue(column, row) {
  if (column.key === 'status') return <Badge tone={STATUS_TONE[row.status]}>{row.status}</Badge>;
  if (column.type === 'date') return fmtDate(row[column.key]);
  if (column.type !== 'money') return column.key === 'invoiceNo' ? <b>{row.invoiceNo}</b> : row[column.key];
  // a variance stands out
  return column.group === VARIANCE && Number(row[column.key]) ? <b className="tw:text-destructive">{inr(row[column.key])}</b> : money(row[column.key]);
}
const SCREEN_COLUMNS = GRID_COLUMNS.map((column) => ({ label: headOf(column), right: column.type === 'money', wrap: ['partyName', 'remark'].includes(column.key), render: (row) => cellValue(column, row) }));

export function Gstr2Screen({ form }) {
  const { result, uploads } = form;
  const totalCells = result ? GRID_COLUMNS.map((column, index) => (index === 0 ? 'Total' : column.type === 'money' ? inr(result.totals[column.key]) : '')) : null;
  const isCut = result && result.count > result.rows.length;
  return (
    <Box title="GSTR 2" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <BoxGrid boxes={SEARCH_BOXES} idPrefix="g2" look={{}} valueOf={(box) => form.filters[box.key]} onChange={(box, value) => form.setBox(box.key, value)} />
        <ActionBar note={form.message}>
          <FileButton accept=".json,application/json" onFiles={(files) => files[0] && form.upload(files[0])} disabled={form.isBusy} variant="secondary" size="lg" className="tw:font-bold">
            <Upload /> Upload
          </FileButton>
          <Btn kind="primary" onClick={form.search} disabled={form.isBusy}><Search /> Search</Btn>
          <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={form.printGrid}><Printer /> Print Grid</Btn>
          <Btn onClick={form.print}><Printer /> Print</Btn>
        </ActionBar>
        <div className="tw:text-entry tw:text-muted-foreground">
          Upload the GSTR-2A or GSTR-2B JSON file as it is downloaded from the GST portal. A month uploaded again takes the place of the earlier file.
        </div>
        {uploads.length > 0 && (
          <Grid title="Uploaded Files" maxHeight={130} rows={uploads} rowKey={(entry) => entry.gstin + '|' + entry.period}
            cols={[
              { label: 'Return Period', render: (entry) => <b>{periodLabel(entry.period)}</b> }, { label: 'GSTIN', render: (entry) => entry.gstin }, { label: 'Documents', right: true, render: (entry) => entry.documents },
              { label: 'File', wrap: true, render: (entry) => entry.fileName }, { label: 'Uploaded By', render: (entry) => entry.uploadedBy }, { label: 'Uploaded On', render: (entry) => fmtDate(entry.uploadedAt) },
              { label: '', w: 44, render: (entry) => (
                <button type="button" title="Remove" aria-label={'Remove ' + periodLabel(entry.period)} className="tw:text-destructive" onClick={() => form.removeUpload(entry)}><Trash2 className="tw:size-3.5" /></button>
              ) },
            ]} />
        )}
        {result && (
          <>
            <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:text-entry tw:font-bold">
              <span id="g2-count">{isCut ? 'First ' + result.rows.length + ' of ' + result.count + ' rows - narrow the search to see the rest (the totals are of all of them)' : result.count + ' rows'}</span>
              <Badge tone="ok">Matched {result.totals.matched}</Badge><Badge tone="warn">Variance {result.totals.variance}</Badge>
              <Badge tone="bad">Not in Books {result.totals.notInBooks}</Badge><Badge tone="brand">Not in GSTR 2 {result.totals.notInGstr2}</Badge>
            </div>
            <Grid title="GSTR 2 against Purchase Invoices" maxHeight={460} rows={result.rows} empty="No document for this search" cols={SCREEN_COLUMNS} foot={totalCells} />
          </>
        )}
      </div>
    </Box>
  );
}
