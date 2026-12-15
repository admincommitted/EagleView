// Bank Reconciliation the way iCAFFE has it: the cheques of a bank between two dates, a Clear Date typed against
// each and saved with Update (an emptied date un-clears the cheque), the dates taken from a CSV instead, and the
// closing balance of the bank statement for the two prints.
import { ChevronDown, ChevronUp, Download, FileDown, Printer, RotateCcw, Save, Search, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DateInput, FileButton } from '@/components/ui';
import { ActionBar, Box, Btn, Grid, fmtDate, inr, todayIso } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { FOOT_BOXES, GRID_COLUMNS, SEARCH_BOXES } from '../bankRecoBoxes';

// the one box of the grid that is typed; the letter q puts today's date, as on iCAFFE
function ClearDateCell({ row, form }) {
  const putToday = (event) => {
    if (event.key !== 'q' && event.key !== 'Q') return;
    event.preventDefault();
    form.setClearDate(row.id, todayIso());
  };
  return (
    <span onKeyDown={putToday}>
      <DateInput id={'br-clear-' + row.id} value={row.clearDate} onValueChange={(value) => form.setClearDate(row.id, value)} wrapperClassName="tw:w-[128px]"
        className={cn(form.isEdited(row) && 'tw:border-warning tw:bg-warning/10')} />
    </span>
  );
}

function cellOf(column, row, form) {
  if (column.key === 'clearDate') return <ClearDateCell row={row} form={form} />;
  if (column.type === 'date') return fmtDate(row[column.key]);
  if (column.type === 'money') return inr(row[column.key]);
  return column.key === 'accountName' ? <b>{row.accountName}</b> : row[column.key];
}

// a click on a heading puts the grid in the order of that column; a second click turns it round
function headOf(column, form) {
  const isSorted = form.sort.key === column.key;
  const Arrow = form.sort.descending ? ChevronDown : ChevronUp;
  return (
    <button type="button" className="tw:inline-flex tw:items-center tw:gap-0.5 tw:font-[inherit]" title={'Sort by ' + column.label} onClick={() => form.sortBy(column.key)}>
      {column.label}{isSorted && <Arrow className="tw:size-3" />}
    </button>
  );
}

export function BankRecoScreen({ form }) {
  const { result, rows } = form;
  const columns = GRID_COLUMNS.map((column) => ({
    label: headOf(column, form), right: column.type === 'money', wrap: ['accountName', 'narration'].includes(column.key), w: column.key === 'clearDate' ? 140 : undefined, render: (row) => cellOf(column, row, form),
  }));
  const totalCells = result && rows.length ? GRID_COLUMNS.map((column, index) => (index === 0 ? 'Total' : ['dr', 'cr'].includes(column.key) ? inr(form.totals[column.key]) : '')) : null;
  const isCut = result && result.count > result.rows.length;
  const gridTitle = !result ? 'Cheques' : isCut
    ? 'First ' + result.rows.length + ' of ' + result.count + ' cheques - narrow the dates to see the rest'
    : 'Cheques (' + result.count + ')' + (form.editedCount ? ' - ' + form.editedCount + ' Clear Date' + (form.editedCount === 1 ? '' : 's') + ' typed, not saved yet' : '');
  return (
    <Box title="Bank Reconciliation" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <BoxGrid boxes={SEARCH_BOXES} idPrefix="br" look={form.look} valueOf={(box) => form.filters[box.key]} onChange={(box, value) => form.setBox(box.key, value)} />
        <ActionBar note={form.note.top}>
          <Btn kind="primary" onClick={form.search} disabled={form.isBusy}><Search /> Search</Btn>
          <FileButton accept=".csv,text/csv" onFiles={(files) => files[0] && form.upload(files[0])} disabled={form.isBusy} variant="secondary" size="lg" className="tw:font-bold">
            <Upload /> Upload
          </FileButton>
          <Btn onClick={form.sampleCsv}><FileDown /> Sample CSV File</Btn>
          <Btn onClick={form.downloadFailed}><Download /> Download Failed Cheque</Btn>
          <Btn onClick={form.printList}><Printer /> Print List</Btn>
        </ActionBar>
        <Grid title={<span id="br-count">{gridTitle}</span>} maxHeight={430} rows={rows} rowKey={(row) => row.id} cols={columns} foot={totalCells}
          empty={result ? 'No cheque for this search' : 'Pick the bank and the dates, then Search'} />
        <Box title="Closing Balance as Per Bank Statement">
          <BoxGrid boxes={FOOT_BOXES} idPrefix="brf" look={{}} valueOf={(box) => form.foot[box.key]} shownOf={(box) => form.foot[box.key]} onChange={(box, value) => form.setFootBox(box.key, value)} />
        </Box>
        <ActionBar note={form.note.foot}>
          <Btn kind="save" onClick={form.update} disabled={form.isBusy}><Save /> Update</Btn>
          <Btn onClick={() => form.print(true)}><Printer /> Print</Btn>
          <Btn onClick={() => form.print(false)}><Printer /> Print Summary</Btn>
          <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
        </ActionBar>
      </div>
    </Box>
  );
}
