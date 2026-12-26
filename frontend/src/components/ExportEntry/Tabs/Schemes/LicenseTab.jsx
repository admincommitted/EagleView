import { useEffect, useMemo, useState } from 'react';
import { Copy, ListPlus, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '@/lib/utils';
import { Button, DateInput, Input, NumberInput, SelectBox } from '@/components/ui';
import { useExportContext } from '../../ExportContext';
import { exportEntryApi } from '../../exportEntryApi';
import { num, isLicenceItem, invOf, itemNoOf, licenceRowErrors } from './schemeUtils';
import { SchemeGrid, StatusText } from './SchemeParts';
import LicenceSearchWindow from './LicenceSearchWindow';
import {
  earlierLicenceLine, licenceBalanceWarning, licenceLinePatch, masterLicenceOf, masterLicencePatch, nextLicenceRow, pickedLicencePatch, qtyAtRate,
  indImpOf, withInsertedLicenceRows, withLicenceRowForItem,
} from './licenceLines';

// Scheme > License (ICEGATE SB "LICENCE" table: registration no / date, item Sr in Part E and Part C, quantity,
// export quantity, indigenous / imported). An item can have more than one licence row. F7 on Reg No lists the
// exporter's licences and leaving Sn C fills the import item and Qty from the Licence master, as iCAFFE does (a
// licence not in the master: from the last use of that licence line).
const IND_IMP_OPTIONS = [{ value: 'M', label: 'M - Imp' }, { value: 'I', label: 'I - Ind' }];
const LICENCE_TYPES = ['DEEC', 'EPCG', 'DFIA'];
const WARN_ROW = 'tw:bg-warning/10 tw:even:bg-warning/10';
const MISSING_DATE = 'tw:[&_input]:border-destructive';
const MAX_ROWS_AT_ONCE = 99;
const onlyDigits = (typed, length) => String(typed).replace(/\D/g, '').slice(0, length);


let sequence = 0;
const newRowId = (itemId) => `L${itemId}-${Date.now().toString(36)}${(sequence++).toString(36)}`;
const blankRow = (item, index) => ({
  id: newRowId(item.id), itemId: item.id, srNo: 1, invNo: invOf(item), itemNo: itemNoOf(item, index),
  regNo: '', regDate: '', snE: '', snC: '', qty: '', expQty: String(item.qty || item.quantity || ''), uqc: item.unit || item.uqc || 'NOS',
  expDesc: String(item.desc || item.description || '').slice(0, 60), impDesc: '', indImp: 'M', licNo: '', licDt: '', licType: 'DEEC', eoQty: '', eoVal: '',
});

const isBlank = (value) => !String(value || '').trim();

// The licence rows of the items now on screen: an item's rows are found by its id first (an item / invoice deleted
// must not move its rows to the next item), then by invoice + item no for rows saved with the job, never taking
// rows of another item on the screen; an item without rows gets one empty row.
function syncedRows(previousRows, items, licenceItems) {
  const rest = [...(previousRows || [])];
  const takeRows = (belongs) => {
    const taken = [];
    for (let position = rest.length - 1; position >= 0; position--) {
      if (belongs(rest[position])) taken.unshift(rest.splice(position, 1)[0]);
    }
    return taken;
  };
  const liveIds = new Set((items || []).map((item) => item.id).filter((id) => id != null));
  const next = [];
  licenceItems.forEach(({ item, index }) => {
    const inv = invOf(item), itm = itemNoOf(item, index);
    let own = item.id != null ? takeRows((row) => row.itemId != null && row.itemId === item.id) : [];
    if (!own.length) own = takeRows((row) => !(row.itemId != null && liveIds.has(row.itemId)) && String(row.invNo || 1) === inv && String(row.itemNo) === itm);
    if (!own.length) own = [blankRow(item, index)];
    own.forEach((row, position) => {
      const synced = { ...row, itemId: item.id, invNo: inv, itemNo: itm, srNo: position + 1, indImp: indImpOf(row.indImp) };
      if (typeof synced.id !== 'string' || !synced.id.startsWith('L')) synced.id = newRowId(item.id);
      if (synced.expQty === undefined || synced.expQty === '') synced.expQty = String(item.qty || item.quantity || row.qty || '');
      next.push(synced);
    });
  });
  const withoutId = (row) => JSON.stringify({ ...row, id: 0 });
  const unchanged = next.length === (previousRows || []).length
    && next.every((row, position) => previousRows[position] && previousRows[position].id === row.id && withoutId(row) === withoutId(previousRows[position]));
  return unchanged ? previousRows : next;
}

export default function LicenseTab() {
  const { items, licenseItems, setLicenseItems, exportData } = useExportContext();
  const shipperId = exportData && exportData.shipperId;
  const shipperIec = String((exportData && exportData.shipperIec) || '').trim();
  const shipperName = exportData && exportData.shipperName;
  const jobId = exportData && exportData.id;
  const [history, setHistory] = useState([]);
  const [licences, setLicences] = useState([]); // the exporter's licences of the Licence master, with their items
  const [historyState, setHistoryState] = useState('loading');
  const [searchRow, setSearchRow] = useState(null); // the row whose F7 opened the Licence Details window
  // iCAFFE's row mark and the boxes of its two buttons: Insert Multiple Rows, Copy Licence Item Wise
  const [pickedId, setPickedId] = useState(null);
  const [rowCount, setRowCount] = useState('');
  const [copyTo, setCopyTo] = useState({ inv: '', item: '' });
  const licenceItems = useMemo(() => (items || []).map((item, index) => ({ item, index })).filter(({ item }) => isLicenceItem(item)), [items]);

  useEffect(() => {
    setLicenseItems((previous) => syncedRows(previous, items, licenceItems));
  }, [licenceItems, setLicenseItems]); // eslint-disable-line react-hooks/exhaustive-deps

  // the exporter's licences and its licence lines on its other jobs, read again when the exporter changes
  useEffect(() => {
    if (!shipperId && !shipperIec) {
      setHistory([]);
      setLicences([]);
      setHistoryState('ready');
      return undefined;
    }
    let isCurrent = true;
    setHistoryState('loading');
    exportEntryApi.licenceHistory({ iec: shipperIec, shipperId, jobId })
      .then((reply) => {
        if (!isCurrent) return;
        setHistory(Array.isArray(reply && reply.data) ? reply.data : []);
        setLicences(Array.isArray(reply && reply.licences) ? reply.licences : []);
        setHistoryState('ready');
      })
      .catch(() => { if (isCurrent) setHistoryState('failed'); });
    return () => { isCurrent = false; };
  }, [shipperId, shipperIec, jobId]);

  // a Qty typed by hand stays; a Qty worked out from the licence follows the Exp Qty
  const changedRow = (row, field, value) => {
    const next = { ...row, [field]: value };
    if (field === 'qty') next.qtyAuto = false;
    // another licence or Sr No: the old import item's balance and Qty no longer apply (the next fill puts its own Qty)
    if (['regNo', 'snE', 'snC'].includes(field)) Object.assign(next, { licQty: 0, usedQty: 0, qtyRate: 0, qtyAuto: true });
    if (field === 'expQty' && row.qtyAuto && row.qtyRate > 0) next.qty = qtyAtRate(row.qtyRate, value) || row.qty;
    return next;
  };
  const update = (id, field, value) => setLicenseItems((previous) => previous.map((row) => (row.id === id ? changedRow(row, field, value) : row)));
  const patchRow = (id, patch) => setLicenseItems((previous) => previous.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const openSearch = (event, row) => {
    if (event.key !== 'F7') return;
    event.preventDefault();
    setSearchRow(row);
  };
  const pickLicence = (line) => {
    if (searchRow) patchRow(searchRow.id, pickedLicencePatch(searchRow, line));
    setSearchRow(null);
  };
  // leaving Sn C: the import item and Qty from the Licence master, else from the last use of this licence line
  const earlierLinePatch = (row) => {
    const item = (items || []).find((one) => one.id === row.itemId);
    const expUnit = item && (item.unit || item.uqc);
    return masterLicencePatch(row, masterLicenceOf(licences, row), { expUnit })
      || licenceLinePatch(row, earlierLicenceLine(history, row), { expUnit });
  };
  const fillFromEarlierLine = (row) => {
    const patch = earlierLinePatch(row);
    if (patch) patchRow(row.id, patch);
  };

  // Insert Multiple Rows: that many rows under the marked row, each the next Sr No C of the one before. A row whose
  // import item the Licence master (or an earlier job) knows comes filled, as if Sn C had been left by hand.
  const insertRows = () => {
    const count = Number(rowCount);
    if (!(count >= 1)) { toast.error('Enter No of Rows to Insert.'); return; }
    if (count > MAX_ROWS_AT_ONCE) { toast.error(`At most ${MAX_ROWS_AT_ONCE} rows at a time.`); return; }
    const inserted = withInsertedLicenceRows(licenseItems, pickedId, count, (row) => newRowId(row.itemId));
    if (!inserted) { toast.error('Please select a row.'); return; }
    const known = new Set((licenseItems || []).map((row) => row.id));
    setLicenseItems(inserted.rows.map((row) => (known.has(row.id) ? row : { ...row, ...earlierLinePatch(row) })));
    setPickedId(inserted.lastId);
    setRowCount('');
    toast.success(`${count} row(s) inserted.`);
  };

  // Copy Licence Item Wise: the marked row becomes a licence row of the item typed in Inv No / Item No
  const copyToItem = () => {
    if (!(licenseItems || []).some((row) => row.id === pickedId)) { toast.error('Please select a row.'); return; }
    if (!copyTo.item) { toast.error('Enter the Item No to copy the licence to.'); return; }
    const inv = String(Number(copyTo.inv) || 1), itemNo = String(Number(copyTo.item));
    const target = licenceItems.find(({ item, index }) => invOf(item) === inv && itemNoOf(item, index) === itemNo);
    if (!target) { toast.error(`Item ${itemNo} of invoice ${inv} is not on this list: it has no licence scheme code.`); return; }
    const picked = licenseItems.find((row) => row.id === pickedId);
    if (picked.itemId === target.item.id) { toast.error('That is the item of the selected row: use + for another row of it.'); return; }
    const source = (items || []).find((one) => one.id === picked.itemId);
    const copied = withLicenceRowForItem(licenseItems, pickedId, source, { ...target.item, invSr: inv, itemSr: itemNo }, (row) => newRowId(row.itemId));
    if (copied.problem) { toast.error(copied.problem); return; }
    setLicenseItems(copied.rows);
    setPickedId(copied.id);
    toast.success(`Licence copied to item ${itemNo} of invoice ${inv}.`);
  };
  const itemKey = (row) => row.invNo + '/' + row.itemNo;
  const addRow = (row) => setLicenseItems((previous) => {
    const sameItem = previous.filter((other) => itemKey(other) === itemKey(row));
    const added = { ...row, ...nextLicenceRow(row), id: newRowId(row.itemId), srNo: sameItem.length + 1 };
    const lastOfItem = previous.map(itemKey).lastIndexOf(itemKey(row));
    const insertAt = (lastOfItem >= 0 ? lastOfItem : previous.findIndex((other) => other.id === row.id)) + 1;
    return [...previous.slice(0, insertAt), added, ...previous.slice(insertAt)];
  });
  const removeRow = (row) => setLicenseItems((previous) => {
    let srNo = 0;
    return previous
      .filter((other) => other.id !== row.id)
      .map((other) => (other.invNo === row.invNo && other.itemNo === row.itemNo ? { ...other, srNo: ++srNo } : other));
  });

  const rows = licenseItems || [];
  const incompleteRows = rows.filter((row) => licenceRowErrors(row).length).length;
  const overBalanceRows = rows.filter((row) => licenceBalanceWarning(row)).length;

  const textCell = (field, { required = false, className } = {}) => (row) => (
    <Input data-allow-text="" aria-invalid={required && isBlank(row[field])} className={className} value={row[field] ?? ''} onChange={(event) => update(row.id, field, event.target.value)} />
  );
  const numberCell = (field, { required = false } = {}) => (row) => (
    <NumberInput align="right" aria-invalid={required && !(num(row[field]) > 0)} value={row[field] ?? ''} onValueChange={(text) => update(row.id, field, text)} />
  );
  const dateCell = (field, { required = false } = {}) => (row) => (
    <DateInput value={row[field] || ''} onValueChange={(ymd) => update(row.id, field, ymd)} wrapperClassName={cn('tw:min-w-[104px]', required && !row[field] && MISSING_DATE)} />
  );

  const columns = [
    {
      key: 'pick', header: '', align: 'center', width: 'tw:w-[26px]',
      cell: (row) => <input type="radio" name="licence-row" aria-label={`Select row ${row.srNo} of item ${row.itemNo}`} checked={pickedId === row.id} onChange={() => setPickedId(row.id)} />,
    },
    { key: 'invNo', header: 'Inv', align: 'center', width: 'tw:w-[40px]', className: 'tw:font-semibold tw:text-success', cell: (row) => row.invNo },
    { key: 'itemNo', header: 'Itm', align: 'center', width: 'tw:w-[40px]', className: 'tw:font-semibold tw:text-head', cell: (row) => row.itemNo },
    { key: 'srNo', header: 'Sr', align: 'center', width: 'tw:w-[34px]', cell: (row) => row.srNo },
    {
      key: 'regNo', header: 'Reg No *', width: 'tw:w-[120px]',
      cell: (row) => (
        <Input data-allow-text="" aria-invalid={isBlank(row.regNo)} placeholder="F7" title="F7: the licences of this job's exporter" value={row.regNo ?? ''}
          onChange={(event) => update(row.id, 'regNo', event.target.value)} onKeyDown={(event) => openSearch(event, row)} />
      ),
    },
    { key: 'regDate', header: 'Reg Dt *', width: 'tw:w-[112px]', cell: dateCell('regDate', { required: true }) },
    { key: 'snE', header: 'Sn E *', width: 'tw:w-[56px]', cell: textCell('snE', { required: true }) },
    {
      key: 'snC', header: 'Sn C *', width: 'tw:w-[56px]',
      cell: (row) => (
        <Input data-allow-text="" aria-invalid={isBlank(row.snC)} title="Leaving this box fills the import item and Qty from the Licence master" value={row.snC ?? ''}
          onChange={(event) => update(row.id, 'snC', event.target.value)} onBlur={() => fillFromEarlierLine(row)} />
      ),
    },
    {
      key: 'qty', header: 'Qty *', width: 'tw:w-[74px]',
      cell: (row) => (
        <NumberInput align="right" aria-invalid={!(num(row.qty) > 0)} value={row.qty ?? ''} onValueChange={(text) => update(row.id, 'qty', text)}
          className={cn(row.qtyAuto && 'tw:bg-success/5 tw:italic', licenceBalanceWarning(row) && 'tw:bg-warning/15 tw:text-warning')}
          title={licenceBalanceWarning(row) || (row.qtyAuto ? 'Worked out from the licence: ' + Number(Number(row.qtyRate).toFixed(5)) + ' per unit of Exp Qty' : undefined)} />
      ),
    },
    { key: 'expQty', header: 'Exp Qty *', width: 'tw:w-[74px]', cell: numberCell('expQty', { required: true }) },
    { key: 'uqc', header: 'UQC', width: 'tw:w-[50px]', cell: textCell('uqc', { className: 'tw:bg-success/5' }) },
    { key: 'expDesc', header: 'Exp Item Desc', cell: textCell('expDesc', { className: 'tw:min-w-[140px]' }) },
    { key: 'impDesc', header: 'Imp Item Desc', cell: textCell('impDesc', { className: 'tw:min-w-[140px]' }) },
    { key: 'indImp', header: 'Ind / Imp', width: 'tw:w-[84px]', cell: (row) => <SelectBox options={IND_IMP_OPTIONS} value={indImpOf(row.indImp)} onValueChange={(value) => update(row.id, 'indImp', value)} /> },
    { key: 'licNo', header: 'Lic No', width: 'tw:w-[100px]', cell: textCell('licNo') },
    { key: 'licDt', header: 'Lic Dt', width: 'tw:w-[112px]', cell: dateCell('licDt') },
    { key: 'licType', header: 'Lic Type', width: 'tw:w-[70px]', cell: (row) => <SelectBox options={LICENCE_TYPES} value={row.licType || 'DEEC'} onValueChange={(value) => update(row.id, 'licType', value)} /> },
    { key: 'eoQty', header: 'EO Qty', width: 'tw:w-[64px]', cell: numberCell('eoQty') },
    { key: 'eoVal', header: 'EO Val', width: 'tw:w-[74px]', cell: numberCell('eoVal') },
    {
      key: 'actions', header: '', width: 'tw:w-[64px]', className: 'tw:whitespace-nowrap',
      cell: (row) => (
        <div className="tw:flex tw:gap-1">
          <Button size="icon-sm" title="Another licence row for this item" onClick={() => addRow(row)}><Plus /></Button>
          {row.srNo > 1 && <Button size="icon-sm" variant="destructive" title="Remove this licence row" onClick={() => removeRow(row)}><X /></Button>}
        </div>
      ),
    },
  ];

  return (
    <div className="tw:flex tw:h-full tw:min-h-0 tw:flex-col tw:p-2">
      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:border tw:border-border tw:bg-background">
        {rows.length > 0 && (
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-1 tw:border-b tw:border-border tw:px-2 tw:py-1 tw:text-[11px]">
            <span className="tw:text-muted-foreground">Select a row, then:</span>
            <Input className="tw:w-[52px]" inputMode="numeric" placeholder="Rows" title="No of rows to insert under the selected row" value={rowCount}
              onChange={(event) => setRowCount(onlyDigits(event.target.value, 2))} />
            <Button size="sm" title="That many rows under the selected row: the same licence, the next Sn C each" onClick={insertRows}><ListPlus /> Insert Multiple Rows</Button>
            <span className="tw:mx-1 tw:h-[18px] tw:w-px tw:bg-border" />
            <Input className="tw:w-[52px]" inputMode="numeric" placeholder="Inv" title="Invoice Sr No of the item to copy to (empty = 1)" value={copyTo.inv}
              onChange={(event) => setCopyTo((previous) => ({ ...previous, inv: onlyDigits(event.target.value, 3) }))} />
            <Input className="tw:w-[52px]" inputMode="numeric" placeholder="Item" title="Item No to copy the selected licence row to" value={copyTo.item}
              onChange={(event) => setCopyTo((previous) => ({ ...previous, item: onlyDigits(event.target.value, 3) }))} />
            <Button size="sm" title="The selected licence row as a row of that item" onClick={copyToItem}><Copy /> Copy Licence Item Wise</Button>
          </div>
        )}
        <SchemeGrid
          className="tw:min-w-[1500px] tw:text-[11px]"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          rowClassName={(row) => (licenceRowErrors(row).length > 0 || licenceBalanceWarning(row)) && WARN_ROW}
          rowTitle={(row) => {
            const missing = licenceRowErrors(row);
            return [missing.length ? 'Missing: ' + missing.join(', ') : '', licenceBalanceWarning(row)].filter(Boolean).join('\n');
          }}
          emptyText="No item has a licence scheme code."
        />
      </div>
      <div className="tw:mt-2 tw:flex tw:flex-col tw:gap-1 tw:rounded tw:border tw:border-border tw:bg-page tw:px-4 tw:py-1.5 tw:text-[11px] tw:md:flex-row tw:md:items-center tw:md:justify-between">
        <StatusText tone={incompleteRows ? 'warn' : 'good'}>
          {incompleteRows ? `${incompleteRows} row(s) incomplete` : `${rows.length} row(s) complete`}
          {overBalanceRows > 0 && ` · ${overBalanceRows} row(s) above the licence balance`}
        </StatusText>
        <span className="tw:text-muted-foreground">* Sent to ICEGATE: Reg No, Reg Dt, Sn E / Sn C (item Sr in Part E / C), Qty, Exp Qty, Ind/Imp. Lic No, type and EO are for your records. F7 on Reg No: this exporter's licences. Leaving Sn C fills the import item and Qty (import qty / export qty of the licence x Exp Qty) from the Licence master, else from the last use of that line.</span>
      </div>
      <LicenceSearchWindow open={Boolean(searchRow)} history={history} licences={licences} exporter={{ shipperId, shipperIec, shipperName }}
        startText={searchRow ? searchRow.regNo : ''} state={historyState} onPick={pickLicence} onClose={() => setSearchRow(null)} />
    </div>
  );
}
