// Inter Branch Transfer - Raise the way iCAFFE has the pages: the boxes of the transfer (Bank / Cash: one account
// and its amount; Journal: a grid of lines), Save, Modify, Delete, Clear, Print, and the Search with its grid (Edit,
// Copy, AuditTrail) - under a tab of its own on the Journal page.
import { useState } from 'react';
import { Box, Grid, LedgerPicker } from '../../ui';
import { AuditTrailWindow, BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { KINDS, footBoxes, headBoxes, raiseBoxes } from '../branchTransferBoxes';
import { JournalLines } from './JournalLines';
import { SearchStrip, TabStrip, VoucherButtons, transferColumns } from './TransferParts';

export function BranchRaiseScreen({ form }) {
  const { opened, rows } = form;
  const isJournal = Boolean(KINDS[form.kind].hasLines);
  const [tab, setTab] = useState('form');
  const boxes = raiseBoxes(form.kind);
  const shownOf = (box) => (box.key === 'voucherNumber' ? (opened ? opened.raise.voucherNumber : '*******') : '');
  // Transfer To: any other branch of the company, also one the user does not work in
  const special = (box) => (box.type === 'target'
    ? <LedgerPicker id="ir-toBranch" list={form.look.targets} value={form.form.toBranch} onChange={(picked) => form.setBox('toBranch', picked || '')} placeholder="Type the branch" />
    : null);
  const grid = (part) => (
    <BoxGrid boxes={part} idPrefix="ir" look={form.look} valueOf={(box) => form.form[box.key]} shownOf={shownOf} special={special}
      lockedOf={(box) => box.key === 'branch' && Boolean(opened)} onChange={(box, value) => form.setBox(box.key, value)} />
  );
  const edit = (row) => { form.edit(row); setTab('form'); };
  const copy = (row) => { form.copy(row); setTab('form'); };
  const columns = transferColumns([['Edit', edit], ['Copy', copy], ['AuditTrail', (row) => form.setAuditOf(row.voucherId)]], true);
  const search = (
    <>
      {isJournal ? <SearchStrip form={form} idPrefix="irs" /> : <Box title="Search"><SearchStrip form={form} idPrefix="irs" /></Box>}
      <Grid title={<span id="ir-total">{rows ? 'Vouchers (' + rows.length + ')' : 'Vouchers'}</span>} maxHeight={330} rows={rows || []} rowKey={(row) => row.id} activeKey={opened ? opened.id : undefined} cols={columns}
        empty={rows ? 'No voucher between these dates' : 'Press Search to list the vouchers raised'} />
      <div className="tw:text-entry tw:text-muted-foreground">A voucher of the list can be changed or deleted till the other branch accepts it.</div>
    </>
  );
  return (
    <Box title={'Inter Branch Transfer - Raise (' + KINDS[form.kind].title + ')'} className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        {isJournal && <TabStrip tabs={[['form', 'Journal'], ['search', 'Search']]} tab={tab} onTab={setTab} idPrefix="ir" />}
        {(!isJournal || tab === 'form') && (
          <>
            <div key={form.clearCount} className="tw:flex tw:flex-col tw:gap-2.5">
              {isJournal ? (
                <>
                  {grid(headBoxes(boxes))}
                  <JournalLines lines={form.form.lines} onLines={(lines) => form.setBox('lines', lines)} look={form.look} idPrefix="irl" needsTarget toBranch={form.form.toBranch} onProblem={form.setMessage} />
                  {grid(footBoxes(boxes))}
                </>
              ) : grid(boxes)}
            </div>
            <VoucherButtons form={form} isOpened={Boolean(opened)} />
          </>
        )}
        {(!isJournal || tab === 'search') && search}
        {form.auditOf && <AuditTrailWindow voucherId={form.auditOf} onClose={() => form.setAuditOf(null)} />}
      </div>
    </Box>
  );
}
