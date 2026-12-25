import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { asList } from '@/utils/asList';
import { infoCodeNeeded } from '@/utils/exportItemForm';
import { infoKindOf, isStandingRow, swInfoProblems, withRowsInserted, withoutBlankRows } from '@/utils/swInfoRules';
import { ritcInfoRowOf } from '@/utils/swInfoRitcRows';
import { Button, ComboInput, DataTable, Input, Label, Modal, NumberInput } from '@/components/ui';
import { SB_INFO_TYPES, infoCodesOf, infoQualsOf } from '../swCodes';
import { useRitcCodes } from '../swRitcCodes';

const toOptions = (pairs) => pairs.map(([value, label]) => ({ value, label }));
const TYPE_OPTIONS = toOptions(SB_INFO_TYPES);
const MAX_NEW_ROWS = 20;

// the SW info rows of the item (mounted while the window is open); Cancel puts back the rows it opened with; code suggestions from the ICES Exports message format 3.7 (other codes can be typed)
// Save keeps iCAFFE's rule: a row that is not complete stays on the screen with what it lacks, and never reaches the SB file
export default function SwInfoModal({ ctx }) {
  const { formData, handleFormChange, setIsSwInfoModalOpen } = ctx;
  const [newRowCount, setNewRowCount] = useState(1);
  const [tickedRows, setTickedRows] = useState([]);
  const [problems, setProblems] = useState([]);
  const rows = asList(formData.swInfos);
  const [rowsAtOpen] = useState(rows);
  // the row of the item's RITC (an Ayush formulation, a medicinal plant) picks its code from iCAFFE's long list
  const ritcKind = ritcInfoRowOf(formData.ritc)?.kind;
  const ritcCodes = useRitcCodes(formData.ritc);
  const ritcCodeOptions = useMemo(() => ritcCodes.map(([value, label]) => ({ value, label })), [ritcCodes]);
  const codeOptionsOf = (row) => (ritcCodeOptions.length && infoKindOf(row) === ritcKind ? ritcCodeOptions : toOptions(infoCodesOf(row.swInfoField1, row.swInfoField2)));
  const close = () => setIsSwInfoModalOpen(false);
  const cancel = () => {
    handleFormChange('swInfos', rowsAtOpen);
    close();
  };
  const putRows = (next) => {
    handleFormChange('swInfos', next);
    setTickedRows([]);
    setProblems([]);
  };
  const save = () => {
    // a row added and left empty is simply dropped; one with something in it has to be complete
    const typed = withoutBlankRows(rows);
    const found = swInfoProblems(typed);
    if (typed.length !== rows.length) putRows(typed);
    setProblems(found);
    if (found.length) toast.error('SW Info is not complete - see the list under the rows');
    else close();
  };

  const setCell = (index, key, value) => {
    const next = [...rows];
    next[index] = { ...next[index], [key]: value };
    handleFormChange('swInfos', next);
    if (problems.length) setProblems([]);
  };
  // new rows go in under the ticked row (the last one, when several are ticked), else at the end
  const addRows = () => putRows(withRowsInserted(rows, Math.max(-1, ...tickedRows), newRowCount, () => ({ id: Date.now() + Math.random() })));
  const removeTickedRows = () => {
    if (!tickedRows.length) {
      toast.error('Tick the row(s) to remove first');
      return;
    }
    // the rows every item carries, and the row of its RITC, are made from the item itself: taken out here they would
    // only come back
    const staying = rows.filter((row, index) => tickedRows.includes(index) && isStandingRow(row, ritcKind));
    if (staying.length) toast(`${staying.map((row) => infoKindOf(row).replace('/', ' / ')).join(', ')} ${staying.length > 1 ? 'go' : 'goes'} with this item and ${staying.length > 1 ? 'stay' : 'stays'}`, { icon: 'ℹ️' });
    putRows(rows.filter((row, index) => !tickedRows.includes(index) || isStandingRow(row, ritcKind)));
  };
  const selection = {
    keys: tickedRows,
    onToggle: (index) => setTickedRows((ticked) => (ticked.includes(index) ? ticked.filter((other) => other !== index) : [...ticked, index])),
    onToggleAll: () => setTickedRows((ticked) => (ticked.length === rows.length ? [] : rows.map((row, index) => index))),
  };

  const comboCell = (key, optionsOf, isNeeded = () => true) => (row, index) => (
    <ComboInput className="tw:min-w-24" listClassName="tw:min-w-72" required={isNeeded(row)} options={optionsOf(row)} value={row[key] || ''} onValueChange={(value) => setCell(index, key, value)} />
  );
  const textCell = (key) => (row, index) => (
    <Input data-allow-text="" className="tw:min-w-20" value={row[key] || ''} onChange={(event) => setCell(index, key, event.target.value)} />
  );
  const columns = [
    { key: 'swInfoField1', header: 'INFO TYPE', cell: comboCell('swInfoField1', () => TYPE_OPTIONS) },
    { key: 'swInfoField2', header: 'INFO QUALIFIER', cell: comboCell('swInfoField2', (row) => toOptions(infoQualsOf(row.swInfoField1))) },
    { key: 'swInfoField3', header: 'INFO CODE', cell: comboCell('swInfoField3', codeOptionsOf, infoCodeNeeded) },
    { key: 'swInfoField4', header: 'INFO TEXT', cell: textCell('swInfoField4') },
    { key: 'swInfoField5', header: 'INFO MSR', cell: textCell('swInfoField5') },
    { key: 'swInfoField6', header: 'INFO UQC', cell: textCell('swInfoField6') },
  ];

  return (
    <Modal
      open title="SW Info" width={900} onClose={cancel} closeOnOutside={false} focusFirst={false}
      footer={(
        <>
          <Button variant="success" onClick={save}>Save</Button>
          <Button variant="default" onClick={() => putRows([])}>Reset</Button>
          <Button onClick={cancel}>Cancel</Button>
        </>
      )}
    >
      <DataTable columns={columns} rows={rows} rowKey={(row, index) => index} selection={selection} emptyText="No SW info row" containerClassName="tw:max-h-[50vh] tw:rounded-sm tw:border tw:border-border" />
      {problems.length > 0 && (
        <ul role="alert" className="tw:m-0 tw:list-none tw:rounded-sm tw:border tw:border-destructive/40 tw:bg-destructive/5 tw:px-2 tw:py-1 tw:text-[12px] tw:text-destructive">
          {problems.map((problem) => <li key={problem}>{problem}</li>)}
        </ul>
      )}
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <Label>No. Of Rows</Label>
        <NumberInput decimals={0} maxLength={2} className="tw:w-[50px]" value={String(newRowCount)}
          onValueChange={(count) => setNewRowCount(Math.min(MAX_NEW_ROWS, parseInt(count, 10) || 1))} />
        <Button variant="default" title="Under the ticked row, or at the end when no row is ticked" onClick={addRows}>+ Add Row</Button>
        <Button variant="destructive" title="Removes the ticked rows" onClick={removeTickedRows}>x Remove Row</Button>
      </div>
    </Modal>
  );
}
