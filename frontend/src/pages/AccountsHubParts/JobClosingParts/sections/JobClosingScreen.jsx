// Job Closing the way iCAFFE has it: the boxes of the search, the Job List with a tick on every job (and one on the
// heading for all of them), the Remarks, and Closed / Open for the jobs ticked.
import { Lock, LockOpen, Search } from 'lucide-react';
import { Checkbox } from '@/components/ui';
import { ActionBar, Badge, Box, Btn, Grid, LedgerPicker, fmtDate } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { GRID_COLUMNS, REMARKS_BOX, SEARCH_BOXES } from '../jobClosingBoxes';

function cellOf(column, row) {
  if (column.key === 'isClosed') return <Badge tone={row.isClosed ? 'bad' : 'ok'}>{row.isClosed ? 'Closed' : 'Open'}</Badge>;
  if (column.type === 'date') return fmtDate(row[column.key]);
  return column.key === 'jobNo' ? <b>{row.jobNo}</b> : row[column.key];
}

export function JobClosingScreen({ form }) {
  const { result, rows, filters } = form;
  // the two boxes whose list follows the box before them: the branch / division of the Scope, the party of its type
  const special = (box) => {
    if (box.type === 'unit') {
      return <LedgerPicker key={filters.scope} id="jc-unit" list={form.units} value={filters.unit} disabled={!filters.scope || filters.scope === 'Company'} onChange={(picked) => form.setBox('unit', picked || '')}
        placeholder={filters.scope === 'Company' ? 'Whole company' : 'Type to search'} />;
    }
    if (box.type === 'party') {
      return <LedgerPicker key={filters.partyType} id="jc-partyLedgerId" list={form.partyList} value={filters.partyLedgerId} disabled={!filters.partyType} onChange={(picked) => form.setBox('partyLedgerId', picked || '')}
        placeholder={filters.partyType ? 'Type to search' : 'Pick the Party Type first'} />;
    }
    return null;
  };
  const selectColumn = {
    label: <Checkbox id="jc-all" aria-label="Select all" checked={form.isAllTicked} onCheckedChange={(checked) => form.tickAll(checked === true)} />, w: 44,
    render: (row) => <Checkbox aria-label={'Select ' + row.jobNo} checked={Boolean(form.ticked[row.jobNo])} onCheckedChange={(checked) => form.tick(row.jobNo, checked === true)} />,
  };
  const columns = [selectColumn, ...GRID_COLUMNS.map((column) => ({ label: column.label, wrap: ['shipperName', 'remarks'].includes(column.key), render: (row) => cellOf(column, row) }))];
  const isCut = result && result.count > rows.length;
  const title = !result ? 'Job List' : isCut ? 'Job List - first ' + rows.length + ' of ' + result.count + ' jobs; narrow the search to see the rest' : 'Job List (' + result.count + ')';
  return (
    <Box title="Job Closing" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <BoxGrid boxes={SEARCH_BOXES} idPrefix="jc" look={{}} valueOf={(box) => filters[box.key]} special={special} onChange={(box, value) => form.setBox(box.key, value)} />
        <ActionBar note={form.note.search}>
          <Btn kind="primary" onClick={form.search} disabled={form.isBusy}><Search /> Search</Btn>
        </ActionBar>
        <BoxGrid boxes={[REMARKS_BOX]} idPrefix="jc" look={{}} valueOf={() => form.remarks} onChange={(box, value) => form.setRemarks(value)} />
        <Grid title={<span id="jc-total">{title}</span>} maxHeight={400} rows={rows} rowKey={(row) => row.jobNo} cols={columns} empty={result ? 'No data found' : 'Fill the boxes above and press Search'} />
        <ActionBar note={form.note.change}>
          <Btn kind="danger" onClick={form.close} disabled={form.isBusy}><Lock /> Closed</Btn>
          <Btn onClick={form.open} disabled={form.isBusy}><LockOpen /> Open</Btn>
        </ActionBar>
      </div>
    </Box>
  );
}
