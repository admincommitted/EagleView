import { useState } from 'react';
import toast from 'react-hot-toast';
import { Copy } from 'lucide-react';
import { Button, DateInput, Input, SelectBox } from '@/components/ui';
import { useExportContext } from '../../ExportContext';
import { EOU_BOXES, IEC_SEARCH_MIN, IEC_SEARCH_TOO_SHORT, eouRowProblem, eouRowsFor, iecPickOf, isEouRowTyped } from '../../../../utils/exportSchemeParts';
import BranchSearchWindow from './BranchSearchWindow';
import IecSearchWindow from './IecSearchWindow';
import { SchemeFootnote, SchemeGrid, SchemeSummary, SummaryNote } from './SchemeParts';

// Scheme > EOU, laid out as iCAFFE's "EOU Detail": one row for every item with the examination at the unit - the
// EOU's IEC and branch, the examining and supervising officers, commissionerate, division, range and the seal.
// An item under an EOU scheme gets the office's row by itself (utils/exportSchemeParts.js: withOfficeEouRows); a row
// of another item that nobody typed in is left alone. The Shipping Bill has no item on these details, so the same examination typed
// against several items goes into the file once. F7 on IEC Code opens iCAFFE's search of the exporters, and F7 on
// Branch Sr No the addresses of the job's own exporter, as iCAFFE does.
// the dot is "not said": a job read from an iCAFFE file can carry it in these two boxes, and it is filed as it is
const YES_NO = [{ value: 'Y', label: 'Y' }, { value: 'N', label: 'N' }, { value: '.', label: '. (not said)' }];
const INCOMPLETE_ROW = 'tw:bg-warning/10 tw:even:bg-warning/10';

export default function EouTab() {
  const { items, exportData, setExportData } = useExportContext();
  const [iecSearch, setIecSearch] = useState(null); // { rowId, startText } while the Search window is open
  const [branchSearchRow, setBranchSearchRow] = useState(null); // the row id while the Exporter Address window is open
  const rows = eouRowsFor(exportData && exportData.eouRows, items);
  const typedRows = rows.filter(isEouRowTyped);
  const incomplete = typedRows.filter((row) => eouRowProblem(row)).length;

  const change = (work) => setExportData((previous) => ({ ...previous, eouRows: work(eouRowsFor(previous.eouRows, items)) }));
  // a box changed by hand: the row is the operator's from now on and no longer follows the job (withOfficeEouRows)
  const update = (id, key, value) => change((list) => list.map((row) => (row.id === id ? { ...row, [key]: value, byOffice: false } : row)));
  // iCAFFE's "Copy To Invoice/Item": the first row that is filled goes to every item
  const copyToAll = () => change((list) => {
    const first = list.find(isEouRowTyped);
    if (!first) return list;
    const boxes = Object.fromEntries(EOU_BOXES.map((box) => [box.key, first[box.key] ?? '']));
    return list.map((row) => (row.isGone ? row : { ...row, ...boxes }));
  });

  // F7 on IEC Code, as on iCAFFE: the search starts from what is in the box, else from the exporter's own IEC, and
  // wants two characters to start with
  const openIecSearch = (event, row) => {
    if (event.key !== 'F7') return;
    event.preventDefault();
    const startText = String(row.iecCode || (exportData && exportData.shipperIec) || '').trim().toUpperCase();
    if (startText.length < IEC_SEARCH_MIN) { toast.error(IEC_SEARCH_TOO_SHORT); return; }
    setIecSearch({ rowId: row.id, startText });
  };
  const pickIec = (line) => {
    const picked = iecPickOf(line);
    change((list) => list.map((row) => (row.id === iecSearch.rowId ? { ...row, ...picked } : row)));
    setIecSearch(null);
  };
  // F7 on Branch Sr No: the exporter's addresses; the line picked gives only the Sr No
  const openBranchSearch = (event, row) => {
    if (event.key !== 'F7') return;
    event.preventDefault();
    setBranchSearchRow(row.id);
  };
  const pickBranch = (line) => {
    change((list) => list.map((row) => (row.id === branchSearchRow ? { ...row, branchSrNo: line.branchSrNo } : row)));
    setBranchSearchRow(null);
  };

  const cellOf = (box) => function cell(row) {
    const isMissing = isEouRowTyped(row) && !box.optional && !String(row[box.key] ?? '').trim();
    if (box.type === 'date') return <DateInput value={row[box.key] || ''} onValueChange={(ymd) => update(row.id, box.key, ymd)} wrapperClassName="tw:min-w-[104px]" />;
    if (box.type === 'yn') return <SelectBox options={YES_NO} value={String(row[box.key] || 'N').toUpperCase()} onValueChange={(value) => update(row.id, box.key, value)} />;
    const isIec = box.key === 'iecCode';
    const isBranch = box.key === 'branchSrNo';
    const f7 = (isIec && openIecSearch) || (isBranch && openBranchSearch);
    return (
      <Input data-allow-text="" maxLength={box.max} aria-invalid={isMissing} aria-label={box.label + ' of item ' + row.invSr + '/' + row.itemSr} value={row[box.key] ?? ''}
        placeholder={f7 ? 'F7' : undefined} title={(isIec && 'F7: search the exporters of the Party Master by IEC') || (isBranch && 'F7: the addresses of this job\'s exporter') || undefined} onKeyDown={f7 ? (event) => f7(event, row) : undefined}
        onChange={(event) => update(row.id, box.key, box.digits ? event.target.value.replace(/\D/g, '') : event.target.value.toUpperCase())} />
    );
  };
  const columns = [
    { key: 'invSr', header: 'Inv', align: 'center', width: 'tw:w-[40px]', className: 'tw:font-semibold tw:text-success', cell: (row) => row.invSr },
    { key: 'itemSr', header: 'Itm', align: 'center', width: 'tw:w-[40px]', className: 'tw:font-semibold tw:text-head', cell: (row) => row.itemSr },
    ...EOU_BOXES.map((box) => ({ key: box.key, header: box.label + (box.optional ? '' : ' *'), width: box.width, cell: cellOf(box) })),
  ];

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col">
      <SchemeSummary title="EOU Detail" actions={<Button size="sm" onClick={copyToAll} disabled={!typedRows.length} title="Put the first filled row on every item"><Copy /> Copy To All Items</Button>}>
        <span>Items: <b>{rows.filter((row) => !row.isGone).length}</b></span>
        <span>Filled: <b>{typedRows.length}</b></span>
        {incomplete > 0 && <SummaryNote tone="warn">{incomplete} row(s) incomplete - Validate Job says what is missing</SummaryNote>}
      </SchemeSummary>

      <SchemeGrid
        className="tw:min-w-[1700px]"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        rowClassName={(row) => isEouRowTyped(row) && eouRowProblem(row) && INCOMPLETE_ROW}
        rowTitle={(row) => (isEouRowTyped(row) ? eouRowProblem(row) : '')}
        emptyText="No item in this job yet - add the items first."
      />

      <SchemeFootnote>
        Only for a shipment of an EOU. Fill the row of an item and every box with * is needed; a row left empty is not sent. The same details on several items go to ICEGATE once.
        F7 on IEC Code searches the exporters of the Party Master; F7 on Branch Sr No lists the addresses of this job's exporter.
        Download Sample and Upload Excel below fill these rows from a sheet (INV NO + ITEM NO; one row per item, as on iCAFFE).
      </SchemeFootnote>

      <IecSearchWindow open={Boolean(iecSearch)} startText={iecSearch ? iecSearch.startText : ''} onPick={pickIec} onClose={() => setIecSearch(null)} />
      <BranchSearchWindow open={Boolean(branchSearchRow)} shipperId={exportData && exportData.shipperId} shipperIec={exportData && exportData.shipperIec}
        onPick={pickBranch} onClose={() => setBranchSearchRow(null)} />
    </div>
  );
}
