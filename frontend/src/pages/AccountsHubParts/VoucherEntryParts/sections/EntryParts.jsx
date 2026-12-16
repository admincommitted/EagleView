// The pieces the Receipt, Payment and Journal Voucher screens are put together from: one box by its kind, a grid of
// boxes in their order, the small windows of a line and the search above the entry boxes.
import { useEffect, useState } from 'react';
import { Printer, RotateCcw, Search } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Button, Input, Modal, NumberInput, SelectBox } from '@/components/ui';
import { ActionBar, Badge, Box, Btn, Field, Grid, LedgerPicker, Money, fmtDate, lookup, statusTone, todayIso } from '../../ui';
import { accountsApi } from '../../accountsApi';
import { printReport } from '../../ReportsDeskParts/reportOutput';
import { BoxInput, RowsBox, blankOf, isBlank, isOn } from '../../MastersDeskParts/sections/MasterCrud';
import { GST_HEADS, branchParts, num, round2 } from '../voucherEntryBoxes';

export const BOX_GRID = 'tw:grid tw:grid-cols-1 tw:items-end tw:gap-3 tw:sm:grid-cols-2 tw:lg:grid-cols-4';
const SEARCH_LIMIT = 500;
const WEEK_DAYS = 7;
const DAY_MS = 86400000;
const daysAgo = (days) => new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);
const dayOf = (value) => (value ? String(value).slice(0, 10) : '');

/** One box by its kind. `shown` is what a locked box displays; `look` holds the lists the pickers offer. */
export function EntryBox({ box, value, shown, onChange, look, disabled, id }) {
  if (box.type === 'shown') return <Input id={id} readOnly tabIndex={-1} value={shown ?? ''} className="tw:bg-muted" />;
  if (box.type === 'branch') {
    return <LedgerPicker id={id} list={look.branches || []} value={value || ''} disabled={disabled} onChange={(picked) => onChange(picked || '')} placeholder="Type the branch" />;
  }
  if (box.type === 'year') {
    return <SelectBox id={id} options={(look.years || []).map((year) => ({ value: year.id, label: year.name || year.code }))} value={value || ''} onValueChange={onChange} placeholder="Select" clearable clearLabel="Select" />;
  }
  const field = box.type === 'book' ? { ...box, type: 'ledger' } : box;
  return <BoxInput id={id} field={field} value={value} look={box.type === 'book' ? { ledger: look.books || [] } : look} form={{}} disabled={disabled} onChange={onChange} />;
}

/** A box under its label; a tick box carries its own label. */
export function BoxField({ box, children }) {
  if (box.type === 'bool') return <div className="tw:flex tw:min-w-0 tw:items-end">{children}</div>;
  return <Field label={box.label} required={box.required} span={box.span}>{children}</Field>;
}

/**
 * Boxes in their order, four to a row. `valueOf(box)` / `onChange(box, value)` read and write them, `shownOf(box)`
 * gives the words of a locked box, `lockedOf(box)` says a box is switched off, and `special(box)` may draw a box in
 * its own way (nothing = the usual box).
 */
export function BoxGrid({ boxes, idPrefix, valueOf, onChange, shownOf = () => '', lockedOf = () => false, onLeave, look, special = () => null }) {
  return (
    <div className={BOX_GRID}>
      {boxes.map((box) => (
        <BoxField key={box.key} box={box}>
          <div className="tw:flex tw:w-full tw:min-w-0" onBlur={onLeave ? () => onLeave(box) : undefined}>
            {special(box) || <EntryBox id={idPrefix + '-' + box.key} box={box} value={valueOf(box)} shown={shownOf(box)} look={look} disabled={lockedOf(box)} onChange={(value) => onChange(box, value)} />}
          </div>
        </BoxField>
      ))}
    </div>
  );
}

const WindowNote = ({ children }) => (children ? <div className="tw:mt-2 tw:text-entry tw:font-bold tw:text-destructive">{children}</div> : null);

/** A window of a few boxes kept as one object (the challan, the Fixed Deposit). */
export function BoxesWindow({ title, boxes, value, onChange, onClose, idPrefix, width = 900, children }) {
  const block = value && typeof value === 'object' ? value : {};
  return (
    <Modal open onClose={onClose} width={width} title={title} closeOnOutside={false} footer={<Button variant="success" onClick={onClose}>OK</Button>}>
      <BoxGrid boxes={boxes} idPrefix={idPrefix} look={{}} valueOf={(box) => block[box.key] ?? box.def ?? ''} onChange={(box, boxValue) => onChange({ ...blankOf(boxes), ...block, [box.key]: boxValue })} />
      {children}
    </Modal>
  );
}

/** A window of rows (multiple TDS, docket-wise, branch-wise). `total` is what the rows should add up to, when they must. */
export function RowsWindow({ title, field, rows, onChange, onClose, look, total }) {
  const [note, setNote] = useState('');
  const used = (rows || []).filter((row) => num(row.amount) > 0);
  const ok = () => {
    const missing = field.cols.find((column) => column.required && used.some((row) => isBlank(row[column.key])));
    if (missing) { setNote('Enter ' + missing.label); return; }
    const sum = round2(used.reduce((all, row) => all + num(row.amount), 0));
    if (total !== undefined && used.length && Math.abs(sum - total) > 0.005) { setNote(field.label + ' amounts should add up to ' + total.toFixed(2) + ' (now ' + sum.toFixed(2) + ')'); return; }
    onClose();
  };
  return (
    <Modal open onClose={onClose} width={720} title={title} closeOnOutside={false} footer={<Button variant="success" onClick={ok}>OK</Button>}>
      <RowsBox field={field} rows={rows || []} look={look} onChange={onChange} />
      <WindowNote>{note}</WindowNote>
    </Modal>
  );
}

/**
 * SGST / CGST / IGST of a block, each with its account, % and amount. A % works the amount out on `base`; the SGST %
 * is copied to CGST. `locked` names the heads that are switched off (IGST inside the state, SGST + CGST outside it).
 */
export function GstRows({ block, onChange, ledgers, base, locked = [], idPrefix }) {
  const set = (changes) => onChange({ ...block, ...changes });
  const amountOf = (rate) => (num(rate) && base ? String(round2(base * num(rate) / 100)) : '');
  const setRate = (key, rate) => set({
    [key + 'Rate']: rate, [key + 'Amount']: amountOf(rate),
    ...(key === 'sgst' && !locked.includes('cgst') ? { cgstRate: rate, cgstAmount: amountOf(rate) } : {}),
  });
  return (
    <table className="tw:w-full tw:border-collapse tw:text-entry">
      <thead><tr>{['', 'Account', '%', 'Amount'].map((heading) => <th key={heading} className="tw:border-b tw:border-border tw:px-1.5 tw:py-1 tw:text-left tw:font-bold">{heading}</th>)}</tr></thead>
      <tbody>
        {GST_HEADS.map(([key, name]) => {
          const off = locked.includes(key);
          return (
            <tr key={key}>
              <td className="tw:px-1.5 tw:py-0.5 tw:font-bold">{name}</td>
              <td className="tw:w-[55%] tw:px-1 tw:py-0.5"><LedgerPicker id={idPrefix + '-' + key + 'LedgerId'} list={ledgers} value={block[key + 'LedgerId'] || ''} disabled={off} onChange={(picked) => set({ [key + 'LedgerId']: picked || '' })} placeholder="Type to search" /></td>
              <td className="tw:px-1 tw:py-0.5"><NumberInput id={idPrefix + '-' + key + 'Rate'} align="right" decimals={2} disabled={off} value={block[key + 'Rate'] ?? ''} onValueChange={(rate) => setRate(key, rate)} /></td>
              <td className="tw:px-1 tw:py-0.5"><NumberInput id={idPrefix + '-' + key + 'Amount'} align="right" decimals={2} disabled={off} value={block[key + 'Amount'] ?? ''} onValueChange={(amount) => set({ [key + 'Amount']: amount })} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Heads that are switched off: IGST when both GST state codes are the same, SGST + CGST when they differ. */
export const lockedGstHeads = (ownStateCode, otherStateCode) => {
  if (!ownStateCode || !otherStateCode) return [];
  return String(ownStateCode) === String(otherStateCode) ? ['igst'] : ['sgst', 'cgst'];
};
/** A block with the heads that are switched off emptied. */
export const withoutLockedGst = (block, locked) => ({ ...block, ...Object.fromEntries(locked.flatMap((key) => [[key + 'LedgerId', ''], [key + 'Rate', ''], [key + 'Amount', '']])) });

export function AuditTrailWindow({ voucherId, onClose }) {
  const [trail, setTrail] = useState(null);
  useEffect(() => {
    const load = async () => {
      try {
        const answer = await accountsApi.voucherDeskAudit(voucherId);
        const voucher = answer.voucher || {};
        setTrail([{ id: 'made', action: 'CREATED', byUser: voucher.createdByName, at: voucher.createdAt }, ...(answer.trail || [])]);
      } catch {
        setTrail([]);
      }
    };
    load();
  }, [voucherId]);
  const changeOf = (entry) => (entry.before && entry.after ? 'Amount ' + entry.before.amount + ' -> ' + entry.after.amount : entry.note || '');
  return (
    <Modal open onClose={onClose} width={720} title="Audit Trail" footer={<Button onClick={onClose}>Close</Button>}>
      <table className="tw:w-full tw:border-collapse tw:text-entry">
        <thead><tr>{['When', 'Action', 'By', 'Change'].map((heading) => <th key={heading} className="tw:border-b tw:border-border tw:px-2 tw:py-1 tw:text-left tw:font-bold">{heading}</th>)}</tr></thead>
        <tbody>
          {(trail || []).map((entry) => (
            <tr key={entry.id}>
              <td className="tw:px-2 tw:py-1">{entry.at ? new Date(entry.at).toLocaleString('en-IN') : ''}</td>
              <td className="tw:px-2 tw:py-1">{entry.action}</td>
              <td className="tw:px-2 tw:py-1">{entry.byUser || '-'}</td>
              <td className="tw:px-2 tw:py-1">{changeOf(entry)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

// ---------------------------------------------------------------- the search above the entry boxes

const blankSearch = (boxes) => ({ ...blankOf(boxes), dateBasis: 'voucher', scope: 'company', from: daysAgo(WEEK_DAYS), to: todayIso() });
const SENT_AS_IS = ['dateBasis', 'from', 'to', 'scope', 'ledgerId', 'voucherType', 'status', 'vno', 'bookLedgerId', 'amount', 'chqNo', 'billNo', 'narration', 'referenceNo', 'dc', 'dcAmount'];

function useEntrySearch({ screen, title, boxes, refreshKey }) {
  const [filters, setFilters] = useState(() => blankSearch(boxes));
  const [rows, setRows] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [years, setYears] = useState([]);
  useEffect(() => {
    const loadYears = async () => { try { setYears(await lookup('years')); } catch { /* the Financial Year list stays empty */ } };
    loadYears();
  }, []);

  const paramsOf = (current) => {
    const params = Object.fromEntries(SENT_AS_IS.filter((key) => !isBlank(current[key])).map((key) => [key, current[key]]));
    const { branchCode, division } = branchParts(current.branch);
    // a screen without the Company / Branch / Division choice looks in the branch that is picked
    if (branchCode) Object.assign(params, { branch: branchCode, division, ...(boxes.some((box) => box.key === 'scope') ? {} : { scope: 'division' }) });
    if (isOn(current.pdc)) params.pdc = '1';
    return params;
  };
  const find = (current) => accountsApi.voucherEntrySearch(screen, paramsOf(current));
  const run = async (current = filters) => {
    setIsBusy(true); setMessage('');
    try { setRows(await find(current)); } catch (error) { setRows([]); setMessage(errorMessage(error)); }
    setIsBusy(false);
  };
  // a voucher saved, changed or deleted below: a list that is on the screen is read again
  useEffect(() => { if (refreshKey && rows) run(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const setFilter = (box, value) => setFilters((current) => {
    const next = { ...current, [box.key]: value };
    const year = box.key === 'fyId' ? years.find((entry) => String(entry.id) === String(value)) : null;
    return year ? { ...next, from: dayOf(year.startDate), to: dayOf(year.endDate) } : next;
  });
  const clear = () => { setFilters(blankSearch(boxes)); setRows(null); setMessage(''); };
  const printList = (list, heading) => printReport({
    title: heading, period: fmtDate(filters.from) + ' to ' + fmtDate(filters.to), scope: 'All', totals: {}, totalKeys: [],
    cols: [['voucherNumber', 'Voucher No'], ['date', 'Voucher Date'], ['status', 'Status'], ['accounts', 'Accounts'], ['totalAmount', 'Amount'], ['chqNo', 'Chq/DD No'], ['narration', 'Narration']].map(([key, label]) => ({ key, label })),
    rows: list.map((voucher) => ({ ...voucher, date: fmtDate(voucher.date), accounts: (voucher.accounts || []).map((account) => account.name + ' ' + account.dc + ' ' + account.amount).join('; ') })),
  });
  const print = () => printList(rows || [], title);
  const printRejected = async () => {
    try { printList(await find({ ...filters, status: 'Rejected' }), title + ' - Reject List'); } catch (error) { setMessage(errorMessage(error)); }
  };
  return { filters, setFilter, rows, isBusy, message, years, run, clear, print, printRejected };
}

const AccountColumn = ({ voucher, side }) => (voucher.accounts || []).map((account, index) => (
  <div key={index}>{account.dc === side ? <Money v={account.amount} side={side} /> : ' '}</div>
));

/** The search on top of a voucher screen: its boxes, Search / Clear / Print and the vouchers found (a click opens one). */
export function EntrySearch({ screen, title, boxes, look, onOpen, activeId, refreshKey, findLabel = 'Search', hasCheque }) {
  const search = useEntrySearch({ screen, title, boxes, refreshKey });
  const { rows } = search;
  const isFull = rows && rows.length >= SEARCH_LIMIT;
  return (
    <Box title={'Search ' + title} className="tw:bg-card">
      <BoxGrid boxes={boxes} idPrefix="vs" look={{ ...look, years: search.years }} valueOf={(box) => search.filters[box.key]} onChange={search.setFilter} />
      <div className="tw:mt-2.5">
        <ActionBar note={search.message}>
          <Btn kind="primary" onClick={() => search.run()} disabled={search.isBusy}><Search /> {findLabel}</Btn>
          <Btn kind="clear" onClick={search.clear}><RotateCcw /> Clear</Btn>
          <Btn onClick={search.print} disabled={!rows || !rows.length}><Printer /> Print</Btn>
          {screen === 'payment' && <Btn onClick={search.printRejected}><Printer /> Reject List</Btn>}
          {rows && <span className="tw:ml-auto tw:text-entry tw:font-bold">{isFull ? 'First 500 vouchers - narrow the search to see the rest' : rows.length + ' vouchers'}</span>}
        </ActionBar>
      </div>
      {rows && (
        <div className="tw:mt-2.5">
          <Grid title="Voucher Details" maxHeight={260} rows={rows} rowKey={(voucher) => voucher.id} activeKey={activeId} onRow={(voucher) => onOpen(voucher.id)} empty="No voucher for this search"
            cols={[
              { label: 'Voucher No.', render: (voucher) => <b className="tw:text-head">{voucher.voucherNumber}</b> },
              { label: 'Voucher Date', render: (voucher) => fmtDate(voucher.date) },
              { label: 'Status', render: (voucher) => <Badge tone={statusTone(voucher.status)}>{voucher.status}</Badge> },
              { label: 'Account Name', wrap: true, render: (voucher) => (voucher.accounts || []).map((account, index) => <div key={index}>{account.name}</div>) },
              { label: 'Debit', right: true, render: (voucher) => <AccountColumn voucher={voucher} side="Dr" /> },
              { label: 'Credit', right: true, render: (voucher) => <AccountColumn voucher={voucher} side="Cr" /> },
              ...(hasCheque ? [{ label: 'Chq/DD No', render: (voucher) => voucher.chqNo || voucher.refNo || '' }, { label: 'Chq/DD Date', render: (voucher) => fmtDate(voucher.chqDate) }] : [{ label: 'Reference No', render: (voucher) => voucher.refNo || '' }]),
              { label: 'Narration', wrap: true, render: (voucher) => <span className="tw:text-muted-foreground">{voucher.narration || ''}</span> },
            ]} />
        </div>
      )}
    </Box>
  );
}
