// What the Raise and the Accept page of an Inter Branch Transfer share: the columns of their grids, the Search
// strip, and the five buttons.
import { ClipboardList, Copy, Pencil, Printer, RotateCcw, Save, Search, SquareCheck, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ActionBar, Badge, Btn, fmtDate, inr } from '../../ui';
import { BoxGrid } from '../../VoucherEntryParts/sections/EntryParts';
import { VOUCHER_COLUMNS } from '../branchTransferBoxes';

const STATUS_TONE = { Waiting: 'warn', Accepted: 'ok', Returned: 'bad' };
const SEARCH_BOXES = [{ key: 'from', label: 'From Date', type: 'date' }, { key: 'to', label: 'To Date', type: 'date' }];
const ICONS = { Edit: Pencil, Copy, AuditTrail: ClipboardList, Select: SquareCheck };

function cellOf(column, row) {
  if (column.type === 'date') return fmtDate(row[column.key]);
  if (column.type === 'money') return Number(row[column.key]) ? inr(row[column.key]) : '';
  return column.key === 'voucherNumber' ? <b>{row.voucherNumber}</b> : row[column.key];
}

/**
 * The columns of a grid of transfers. `actions` = [[name, onClick(row)], ...] come first, one small button each
 * (Edit, Copy, AuditTrail, Select); `withStatus` adds where the transfer stands.
 */
export function transferColumns(actions, withStatus) {
  const actionColumns = actions.map(([name, onClick]) => {
    const Icon = ICONS[name];
    return {
      label: name, w: name === 'AuditTrail' ? 76 : 50,
      render: (row) => (
        <button type="button" title={name} aria-label={name + ' ' + (row.voucherNumber || row.refNo)} className="tw:inline-flex tw:size-5 tw:items-center tw:justify-center tw:text-primary" onClick={() => onClick(row)}>
          <Icon className="tw:size-3.5" />
        </button>
      ),
    };
  });
  const columns = VOUCHER_COLUMNS.map((column) => ({ label: column.label, right: column.type === 'money', wrap: column.key === 'accountName', render: (row) => cellOf(column, row) }));
  const status = { label: 'Status', render: (row) => <Badge tone={STATUS_TONE[row.status]}>{row.status}</Badge> };
  return [...actionColumns, ...columns, ...(withStatus ? [status] : [])];
}

/** The two tabs of a page: its own (Bank, Cash or Journal) and Search. */
export function TabStrip({ tabs, tab, onTab, idPrefix }) {
  return (
    <div role="tablist" className="tw:flex tw:gap-1 tw:border-b tw:border-primary/30">
      {tabs.map(([id, label]) => (
        <button key={id} type="button" role="tab" id={idPrefix + '-tab-' + id} aria-selected={tab === id} onClick={() => onTab(id)}
          className={cn('tw:rounded-t-md tw:px-3 tw:py-1 tw:text-entry tw:font-bold', tab === id ? 'tw:bg-primary tw:text-primary-foreground' : 'tw:bg-primary/10 tw:text-head')}>{label}</button>
      ))}
    </div>
  );
}

/** From Date, To Date and Search. */
export function SearchStrip({ form, idPrefix }) {
  return (
    <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-2.5">
      <div className="tw:min-w-[320px] tw:flex-1"><BoxGrid boxes={SEARCH_BOXES} idPrefix={idPrefix} look={{}} valueOf={(box) => form.search[box.key]} onChange={(box, value) => form.setSearchBox(box.key, value)} /></div>
      <Btn kind="primary" onClick={form.query} disabled={form.isBusy}><Search /> Search</Btn>
    </div>
  );
}

/** Save, Modify, Delete, Clear, Print: Save for a new voucher, Modify and Delete for one opened from the Search. */
export function VoucherButtons({ form, isOpened }) {
  return (
    <ActionBar note={form.message}>
      <Btn kind="save" onClick={form.save} disabled={form.isBusy || isOpened}><Save /> Save</Btn>
      <Btn kind="primary" onClick={form.modify} disabled={form.isBusy || !isOpened}><Pencil /> Modify</Btn>
      <Btn kind="danger" onClick={form.remove} disabled={form.isBusy || !isOpened}><Trash2 /> Delete</Btn>
      <Btn kind="clear" onClick={form.clear}><RotateCcw /> Clear</Btn>
      <Btn onClick={form.print}><Printer /> Print</Btn>
    </ActionBar>
  );
}
