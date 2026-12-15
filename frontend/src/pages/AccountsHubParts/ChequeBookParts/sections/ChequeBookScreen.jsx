// Cheque Book Management the way iCAFFE has it: the Search (opened from its tab) with Query, Clear, and Cancel /
// Un-Cancel Cheque with their Remarks; the five boxes of Add New Cheque(s); and the grid of cheque leaves, where a
// leaf is picked with Select.
import { Ban, Check, ChevronDown, ChevronRight, ChevronUp, Plus, RotateCcw, Search, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActionBar, Badge, Box, Btn, Grid, fmtDate, inr } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { ADD_BOXES, GRID_COLUMNS, REMARKS_BOX, SEARCH_BOXES } from '../chequeBookBoxes';

const STATUS_TONE = { Issued: 'ok', 'Not Issued': 'brand', Cancelled: 'bad', PDC: 'warn' };

function cellOf(column, row) {
  if (column.key === 'status') {
    return <span title={row.remarks || undefined}><Badge tone={STATUS_TONE[row.status]}>{row.status}</Badge>{row.remarks && <div className="tw:text-[10px] tw:text-muted-foreground">{row.remarks}</div>}</span>;
  }
  if (column.type === 'date') return fmtDate(row[column.key]);
  if (column.type === 'money') return inr(row[column.key]);
  return column.key === 'chequeNo' ? <b>{row.chequeNo}</b> : row[column.key];
}

// a click on a heading puts the grid in the order of that column; a second click turns it round
function headOf(column, form) {
  const isSorted = form.sort && form.sort.key === column.key;
  const Arrow = form.sort && form.sort.descending ? ChevronDown : ChevronUp;
  return (
    <button type="button" className="tw:inline-flex tw:items-center tw:gap-0.5 tw:font-[inherit]" title={'Sort by ' + column.label} onClick={() => form.sortBy(column.key)}>
      {column.label}{isSorted && <Arrow className="tw:size-3" />}
    </button>
  );
}

function SearchPanel({ form }) {
  return (
    <div key={form.clearCount.search} id="cq-panel" className="tw:flex tw:flex-col tw:gap-2.5">
      <BoxGrid boxes={SEARCH_BOXES} idPrefix="cq" look={form.look} valueOf={(box) => form.filters[box.key]} onChange={(box, value) => form.setBox(box.key, value)} />
      <ActionBar note={form.note.search}>
        <Btn kind="primary" onClick={form.query} disabled={form.isBusy}><Search /> Query</Btn>
        <Btn kind="clear" onClick={form.clearQuery}><RotateCcw /> Clear</Btn>
      </ActionBar>
      <BoxGrid boxes={[REMARKS_BOX]} idPrefix="cq" look={{}} valueOf={() => form.remarks} onChange={(box, value) => form.setRemarks(value)} />
      <ActionBar note={form.note.cancel}>
        <Btn kind="danger" onClick={form.cancelCheque} disabled={form.isBusy}><Ban /> Cancel Cheque</Btn>
        <Btn onClick={form.uncancelCheque} disabled={form.isBusy}><Undo2 /> Un-Cancel Cheque</Btn>
        <span className="tw:text-entry tw:text-muted-foreground">{form.picked ? 'Cheque ' + form.picked.chequeNo + ' of ' + form.picked.bankName + ' is picked' : 'Pick a cheque in the grid with Select'}</span>
      </ActionBar>
    </div>
  );
}

export function ChequeBookScreen({ form }) {
  const { result, rows } = form;
  const Fold = form.isSearchOpen ? ChevronDown : ChevronRight;
  const selectColumn = {
    label: 'Select', w: 56,
    render: (row) => (
      <button type="button" title="Select" aria-label={'Select cheque ' + row.chequeNo} aria-pressed={form.picked ? form.picked.key === row.key : false}
        className={cn('tw:inline-flex tw:size-5 tw:items-center tw:justify-center tw:rounded-full tw:border', form.picked && form.picked.key === row.key ? 'tw:border-success tw:bg-success tw:text-white' : 'tw:border-success/60 tw:text-success')}
        onClick={() => form.pick(row)}><Check className="tw:size-3" /></button>
    ),
  };
  const columns = [selectColumn, ...GRID_COLUMNS.map((column) => ({ label: headOf(column, form), right: column.type === 'money', wrap: ['party', 'payTo', 'bankName'].includes(column.key), render: (row) => cellOf(column, row) }))];
  const isCut = result && result.count > result.rows.length;
  const gridTitle = !result ? 'Cheques' : isCut ? 'First ' + result.rows.length + ' of ' + result.count + ' cheques - narrow the search to see the rest' : 'Cheques (' + result.count + ')';
  return (
    <Box title="Cheque Book Management" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <Box title={(
          <button type="button" id="cq-tab" aria-expanded={form.isSearchOpen} className="tw:inline-flex tw:items-center tw:gap-1 tw:font-[inherit]" onClick={() => form.setIsSearchOpen(!form.isSearchOpen)}>
            <Fold className="tw:size-3.5" /> Search
          </button>
        )} pad={form.isSearchOpen ? 10 : 0}>
          {form.isSearchOpen && <SearchPanel form={form} />}
        </Box>
        <div key={form.clearCount.add}>
          <BoxGrid boxes={ADD_BOXES} idPrefix="cb" look={form.look} valueOf={(box) => form.book[box.key]} onChange={(box, value) => form.setBookBox(box.key, value)} />
        </div>
        <ActionBar note={form.note.add}>
          <Btn kind="save" onClick={form.addBook} disabled={form.isBusy}><Plus /> Add New Cheque(s)</Btn>
          <Btn kind="clear" onClick={form.clearBook}><RotateCcw /> Clear</Btn>
        </ActionBar>
        <Grid title={<span id="cb-total">{gridTitle}</span>} maxHeight={400} rows={rows} rowKey={(row) => row.key} activeKey={form.picked ? form.picked.key : undefined} cols={columns}
          empty={result ? 'No cheque for this search' : 'Open Search and press Query, or add a cheque book'} />
        {result && result.cutBooks.length > 0 && (
          <div className="tw:text-entry tw:text-muted-foreground">Only the first 1000 cheques are listed of the cheque book {result.cutBooks.join(', ')}.</div>
        )}
      </div>
    </Box>
  );
}
