// Approval System the way iCAFFE has it (its Vouchers part): the search by Voucher Type and Sub Type, the list with an
// Approve and a Reject for every voucher and ticks for Approve All, Reject All and Print, and the Rejection Remarks.
import { useNavigate } from 'react-router-dom';
import { Check, Eraser, Pencil, Printer, Search, X } from 'lucide-react';
import { Checkbox, Input } from '@/components/ui';
import { ActionBar, Badge, Box, Btn, Grid, LedgerPicker, fmtDate, inr } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { GRID_COLUMNS, REMARKS_BOX, SEARCH_BOXES, SUB_TYPES, editLinkOf, isLocked } from '../approvalSystemBoxes';

const TONES = { Approved: 'ok', Rejected: 'bad', Pending: 'warn', Returned: 'warn' };

function cellOf(column, row) {
  if (column.key === 'status') return <Badge tone={TONES[row.status] || 'warn'}>{row.status}</Badge>;
  if (column.type === 'date') return fmtDate(row[column.key]);
  if (column.type === 'money') return row[column.key] ? inr(row[column.key]) : '';
  return column.key === 'voucherNo' ? <b>{row.voucherNo}</b> : row[column.key];
}

// a heading with its tick for every voucher of the list
const TickHead = ({ label, name, form, kind }) => (
  <span className="tw:inline-flex tw:items-center tw:gap-1.5">{label} <Checkbox aria-label={name} checked={form.isAllTicked(kind)} onCheckedChange={(checked) => form.tickAll(kind, checked === true)} /></span>
);

export function ApprovalSystemScreen({ form }) {
  const navigate = useNavigate();
  const { filters, result, rows, rejecting } = form;
  const boxes = SEARCH_BOXES.map((box) => (box.key === 'subType' ? { ...box, options: SUB_TYPES[filters.voucherType] || [] } : box));
  const special = (box) => (box.type === 'unit'
    ? <LedgerPicker key={filters.scope} id="ap-unit" list={form.units} value={filters.unit} disabled={!filters.scope || filters.scope === 'Company'} onChange={(picked) => form.setBox('unit', picked || '')}
        placeholder={filters.scope === 'Company' || !filters.scope ? 'Whole company' : 'Type to search'} />
    : null);
  const tickOf = (kind, row, word, isOpen) => <Checkbox aria-label={word + ' ' + row.voucherNo} disabled={!isOpen} checked={Boolean(form.ticks[kind][row.id])} onCheckedChange={(checked) => form.tick(kind, row.id, checked === true)} />;
  const columns = [
    { label: 'Approve', w: 86, render: (row) => <Btn small kind="save" title={'Approve ' + row.voucherNo + ' now'} onClick={() => form.approveOne(row)} disabled={form.isBusy || !row.canApprove}><Check /> Approve</Btn> },
    { label: <TickHead label="Approve All" name="Approve all" form={form} kind="approve" />, w: 104, render: (row) => tickOf('approve', row, 'Approve', row.canApprove) },
    { label: 'Reject', w: 78, render: (row) => <Btn small kind="danger" title={'Reject ' + row.voucherNo + ' now'} onClick={() => form.rejectOne(row)} disabled={form.isBusy || !row.canReject}><X /> Reject</Btn> },
    { label: <TickHead label="Reject All" name="Reject all" form={form} kind="reject" />, w: 96, render: (row) => tickOf('reject', row, 'Reject', row.canReject) },
    { label: <TickHead label="Print" name="Print all" form={form} kind="print" />, w: 70, render: (row) => tickOf('print', row, 'Print', true) },
    { label: 'Verified By', render: (row) => row.verifiedBy },
    { label: 'Edit', w: 48, render: (row) => <Btn small title={'Edit ' + row.voucherNo} onClick={() => navigate(editLinkOf(form.searched.subType, row.id))}><Pencil /></Btn> },
    ...GRID_COLUMNS.map((column) => ({ label: column.label, right: column.type === 'money', wrap: column.key === 'accountName', render: (row) => cellOf(column, row) })),
  ];
  const isCut = result && result.count > rows.length;
  const title = !result ? 'Vouchers' : isCut ? 'Vouchers - first ' + rows.length + ' of ' + result.count + '; narrow the search to see the rest' : form.searched.subType + ' (' + result.count + ')';
  return (
    <Box title="Approval System" className="tw:bg-card">
      <div className="tw:flex tw:flex-col tw:gap-2.5">
        <BoxGrid boxes={boxes} idPrefix="ap" look={{}} valueOf={(box) => filters[box.key]} shownOf={() => form.yearName} lockedOf={(box) => isLocked(box.key, filters)} special={special}
          onChange={(box, value) => form.setBox(box.key, value)} />
        <ActionBar note={form.note.search}>
          <Btn kind="primary" onClick={form.search} disabled={form.isBusy}><Search /> Search</Btn>
          <Btn kind="clear" onClick={form.clear} disabled={form.isBusy}><Eraser /> Clear</Btn>
        </ActionBar>
        <BoxGrid boxes={[REMARKS_BOX]} idPrefix="ap" look={{}} valueOf={() => form.remarks} onChange={(box, value) => form.setRemarks(value)} />
        <ActionBar note={form.note.act}>
          <Btn kind="save" onClick={form.approveTicked} disabled={form.isBusy}><Check /> Approve All Vouchers</Btn>
          <Btn kind="danger" onClick={form.rejectTicked} disabled={form.isBusy}><X /> Reject All Vouchers</Btn>
          <Btn onClick={form.printTicked} disabled={form.isBusy}><Printer /> Print</Btn>
          <Btn onClick={form.printGrid} disabled={form.isBusy}><Printer /> Print Grid</Btn>
        </ActionBar>
        {rejecting && (
          <Box title={'Reject ' + rejecting.row.voucherNo + ' - a rejected voucher is taken out of the books'}>
            <div className="tw:flex tw:items-center tw:gap-2">
              <Input id="ap-reject-text" data-allow-text autoFocus maxLength={250} className="tw:flex-1" value={rejecting.text} onChange={(event) => form.setRejectText(event.target.value)} placeholder="Why it is rejected" />
              <Btn kind="danger" onClick={form.confirmReject} disabled={form.isBusy}>Ok</Btn>
              <Btn onClick={form.cancelReject} disabled={form.isBusy}>Cancel</Btn>
            </div>
          </Box>
        )}
        <Grid title={<span id="ap-total">{title}</span>} maxHeight={420} rows={rows} rowKey={(row) => row.id} cols={columns} empty={result ? 'No Record Found.' : 'Pick the Voucher Type and Sub Type, then Search'} />
      </div>
    </Box>
  );
}
