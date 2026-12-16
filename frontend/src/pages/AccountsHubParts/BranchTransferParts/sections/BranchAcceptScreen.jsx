// Inter Branch Transfer - Accept the way iCAFFE has the pages: under the first tab the boxes and the grid of
// transfers waiting to be accepted (Select) - a journal transfer with the grid of its lines -, under Search the
// vouchers already accepted (Edit, AuditTrail).
import { Box, Grid, fmtDate, inr } from '../../ui';
import { AuditTrailWindow, BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { KINDS, acceptBoxes, footBoxes, headBoxes } from '../branchTransferBoxes';
import { JournalLines } from './JournalLines';
import { SearchStrip, TabStrip, VoucherButtons, transferColumns } from './TransferParts';

// the boxes that show what the raising branch sent
function shownOfRaise(key, view) {
  if (!view) return '';
  const { raise } = view;
  if (key === 'source') return [raise.branchCode, raise.division].filter(Boolean).join(' / ');
  if (key === 'amount') return inr(raise.amount);
  if (key === 'docDate') return fmtDate(raise.docDate);
  return key === 'bankName' ? raise.accountName : raise[key] || '';
}

export function BranchAcceptScreen({ form }) {
  const { picked, rows } = form;
  const isJournal = Boolean(KINDS[form.kind].hasLines);
  const boxes = acceptBoxes(form.kind);
  const pendingColumns = transferColumns([['Select', form.select]], false);
  const acceptedColumns = transferColumns([['Edit', form.edit], ['AuditTrail', (row) => form.setAuditOf(row.voucherId)]], false);
  const grid = (part) => (
    <BoxGrid boxes={part} idPrefix="ia" look={form.look} valueOf={(box) => form.form[box.key]} shownOf={(box) => shownOfRaise(box.key, picked)}
      lockedOf={(box) => box.key === 'branch' && form.isAccepted} onChange={(box, value) => form.setBox(box.key, value)} />
  );
  const pending = (
    <Grid title={<span id="ia-pending">{'Pending transfers (' + form.pending.length + ')'}</span>} maxHeight={isJournal ? 180 : 280} rows={form.pending} rowKey={(row) => row.id}
      activeKey={picked && !form.isAccepted ? picked.id : undefined} cols={pendingColumns} empty="No transfer is waiting to be accepted by your branch" />
  );
  return (
    <Box title={'Inter Branch Transfer - Accept (' + KINDS[form.kind].title + ')'} className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <TabStrip tabs={[['form', KINDS[form.kind].title], ['search', 'Search']]} tab={form.tab} onTab={form.setTab} idPrefix="ia" />
        {form.tab === 'form' && (
          <>
            <div key={form.clearCount} className="tw:flex tw:flex-col tw:gap-2.5">
              {isJournal ? (
                <>
                  {grid(headBoxes(boxes))}
                  {pending}
                  <JournalLines lines={form.form.lines} onLines={(lines) => form.setBox('lines', lines)} look={form.look} idPrefix="ial" onProblem={form.setMessage}
                    lockedNote={picked ? '' : 'Select a transfer of the pending grid first'} />
                  {grid(footBoxes(boxes))}
                </>
              ) : grid(boxes)}
            </div>
            <VoucherButtons form={form} isOpened={form.isAccepted} />
            {!isJournal && pending}
          </>
        )}
        {form.tab === 'search' && (
          <>
            <SearchStrip form={form} idPrefix="ias" />
            <Grid title={<span id="ia-total">{'Accepted vouchers (' + (rows ? rows.length : 0) + ')'}</span>} maxHeight={360} rows={rows || []} rowKey={(row) => row.id} cols={acceptedColumns} empty="No voucher between these dates" />
          </>
        )}
        {form.auditOf && <AuditTrailWindow voucherId={form.auditOf} onClose={() => form.setAuditOf(null)} />}
      </div>
    </Box>
  );
}
