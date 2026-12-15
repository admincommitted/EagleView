// Month Closing the way iCAFFE has it: Month Close - Scope, Financial Year, Select Month, Closed / Open - and the
// Closed Month List with its own Financial Year, Select Month and Search.
import { Lock, LockOpen, Search } from 'lucide-react';
import { ActionBar, Box, Btn, Grid, fmtDate } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { CLOSE_BOXES, GRID_COLUMNS, LIST_BOXES } from '../monthClosingBoxes';

export function MonthClosingScreen({ form }) {
  const columns = GRID_COLUMNS.map((column) => ({ label: column.label, render: (row) => (column.type === 'date' ? fmtDate(row[column.key]) : column.key === 'monthName' ? <b>{row.monthName}</b> : row[column.key]) }));
  return (
    <Box title="Month Closing" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <Box title="Month Close">
          <div className="tw:flex tw:flex-col tw:gap-2.5">
            <BoxGrid boxes={CLOSE_BOXES} idPrefix="mc" look={form.look} valueOf={(box) => form.form[box.key]} shownOf={() => 'Whole company'} onChange={(box, value) => form.setBox(box.key, value)} />
            <ActionBar note={form.note.close}>
              <Btn kind="danger" onClick={form.close} disabled={form.isBusy}><Lock /> Closed</Btn>
              <Btn onClick={form.open} disabled={form.isBusy}><LockOpen /> Open</Btn>
              <span className="tw:text-entry tw:text-muted-foreground">Leave Select Month empty for all twelve months of the year.</span>
            </ActionBar>
          </div>
        </Box>
        <Box title="Closed Month List">
          <div className="tw:flex tw:flex-col tw:gap-2.5">
            <BoxGrid boxes={LIST_BOXES} idPrefix="ml" look={form.look} valueOf={(box) => form.listBoxes[box.key]} onChange={(box, value) => form.setListBox(box.key, value)} />
            <ActionBar note={form.note.list}>
              <Btn kind="primary" onClick={form.search} disabled={form.isBusy}><Search /> Search</Btn>
            </ActionBar>
            <Grid title={<span id="ml-total">{form.rows ? 'Closed months (' + form.rows.length + ')' : 'Closed months'}</span>} maxHeight={330} rows={form.rows || []} rowKey={(row) => row.id} cols={columns}
              empty={form.rows ? 'No month is closed' : 'Pick the year and the month, then Search'} />
          </div>
        </Box>
      </div>
    </Box>
  );
}
