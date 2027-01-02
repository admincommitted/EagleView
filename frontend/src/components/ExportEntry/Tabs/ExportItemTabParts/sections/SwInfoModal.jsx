import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { asList } from '@/utils/asList';
import { indianStates, infoCodeNeeded, stateByCode, withSourceState } from '@/utils/exportItemForm';
import { infoKindOf, isLockedBox, isStandingRow, swInfoProblems, withRowsInserted, withoutBlankRows } from '@/utils/swInfoRules';
import { ritcInfoRowOf } from '@/utils/swInfoRitcRows';
import { listedRitcs, noRodtepRowNote, rodtepEnded, rodtepRowNotDue } from '@/utils/rodtepDue';
import { Button, ComboInput, DataTable, Input, Label, Modal, NumberInput, SearchSelect } from '@/components/ui';
import { SB_INFO_TYPES, infoCodesOf, infoQualsOf } from '../swCodes';
import { districtsOf } from '../districtCodes';
import { useRitcCodes } from '../swRitcCodes';

const toOptions = (pairs) => pairs.map(([value, label]) => ({ value, label }));
const TYPE_OPTIONS = toOptions(SB_INFO_TYPES);
const MAX_NEW_ROWS = 20;

// the SW info rows of the item (mounted while the window is open); Cancel puts back the rows it opened with; code suggestions from the ICES Exports message format 3.7 (other codes can be typed)
// Save keeps iCAFFE's rule: a row that is not complete stays on the screen with what it lacks, and never reaches the SB file
export default function SwInfoModal({ ctx }) {
  const { formData, setFormData, handleFormChange, setIsSwInfoModalOpen, states, exportData, rodtepsMaster, schemeDays } = ctx;
  const [newRowCount, setNewRowCount] = useState(1);
  const [tickedRows, setTickedRows] = useState([]);
  const [problems, setProblems] = useState([]);
  const rows = asList(formData.swInfos);
  const [rowsAtOpen] = useState(rows);
  // the state and district rows are the item's own Source State and District: chosen here they change on the item
  // too, so Cancel puts those back as well
  const [originAtOpen] = useState({ sourceState: formData.sourceState || '', stateCode: formData.stateCode || '', districtCode: formData.districtCode || '' });
  // the row of the item's RITC (an Ayush formulation, a medicinal plant) picks its code from iCAFFE's long list
  const ritcKind = ritcInfoRowOf(formData.ritc)?.kind;
  const ritcCodes = useRitcCodes(formData.ritc);
  const ritcCodeOptions = useMemo(() => ritcCodes.map(([value, label]) => ({ value, label })), [ritcCodes]);
  const codeOptionsOf = (row) => (ritcCodeOptions.length && infoKindOf(row) === ritcKind ? ritcCodeOptions : toOptions(infoCodesOf(row.swInfoField1, row.swInfoField2)));
  // an item that does not claim RoDTEP has no DTY / RDT row once customs takes none for it: the window says why
  const listed = useMemo(() => listedRitcs(rodtepsMaster), [rodtepsMaster]);
  const noRodtepRow = formData.rodtep === 'Y' ? '' : noRodtepRowNote(rodtepRowNotDue({ ended: rodtepEnded(schemeDays, exportData), listed, ritc: formData.ritc }), schemeDays);
  const close = () => setIsSwInfoModalOpen(false);
  const cancel = () => {
    setFormData((previous) => ({ ...previous, ...originAtOpen, swInfos: rowsAtOpen }));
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

  const isLocked = (row, key) => isLockedBox(row, key, ritcKind);
  const comboCell = (key, optionsOf, isNeeded = () => true) => (row, index) => (
    <ComboInput className="tw:min-w-24" listClassName="tw:min-w-72" disabled={isLocked(row, key)} required={isNeeded(row) && !isLocked(row, key)} options={optionsOf(row)} value={row[key] || ''} onValueChange={(value) => setCell(index, key, value)} />
  );
  const textCell = (key, hintOf = () => undefined) => (row, index) => (
    <Input data-allow-text="" className="tw:min-w-20" disabled={isLocked(row, key)} placeholder={hintOf(row)} value={row[key] || ''} onChange={(event) => setCell(index, key, event.target.value)} />
  );
  // a quantity not known yet reads 0, as in iCAFFE's window, and is still asked for on Save
  const zeroHint = (row) => (['CHR/SQC', 'DTY/RDT'].includes(infoKindOf(row)) ? '0' : undefined);
  // State and district of origin show as iCAFFE's window shows them, the code with the name ("07 | DELHI",
  // "77 | CENTRAL"), and are found by typing either the code or the name; the row keeps the code. They are the
  // Source State and District of the item, so choosing one here fills the item form as well
  const stateOptions = useMemo(() => indianStates(states).map((state) => ({ value: String(state.taxCode), label: `${String(state.taxCode).padStart(2, '0')} | ${state.stateName}` })), [states]);
  const districtOptions = districtsOf(formData.stateCode).map(([code, name]) => ({ value: code, label: `${code} | ${name}` }));
  const pickState = (code) => {
    const state = stateByCode(states, code);
    if (state) setFormData((previous) => withSourceState(previous, state, districtsOf(state.taxCode)));
    if (problems.length) setProblems([]);
  };
  const pickDistrict = (code) => {
    handleFormChange('districtCode', code);
    if (problems.length) setProblems([]);
  };
  const stateCell = () => (
    <SearchSelect className="tw:min-w-24" required clearable={false} placeholder="Select state" options={stateOptions}
      emptyText={stateOptions.length ? 'No state of that code or name' : 'The state list is not loaded - press Ctrl+F5 to load the page again'}
      value={String(stateByCode(states, formData.stateCode)?.taxCode ?? '')} onValueChange={pickState} />
  );
  const districtCell = () => (
    <SearchSelect className="tw:min-w-24" required clearable={false} placeholder={formData.stateCode ? 'Select district' : 'Pick state first'} options={districtOptions}
      emptyText={formData.stateCode ? 'No district of that code or name' : 'Pick the state first'}
      value={formData.districtCode || ''} onValueChange={pickDistrict} />
  );
  const codeCell = (row, index) => {
    if (infoKindOf(row) === 'ORC/STO') return stateCell();
    if (infoKindOf(row) === 'ORC/DOO') return districtCell();
    return comboCell('swInfoField3', codeOptionsOf, infoCodeNeeded)(row, index);
  };
  const columns = [
    { key: 'swInfoField1', header: 'INFO TYPE', cell: comboCell('swInfoField1', () => TYPE_OPTIONS) },
    { key: 'swInfoField2', header: 'INFO QUALIFIER', cell: comboCell('swInfoField2', (row) => toOptions(infoQualsOf(row.swInfoField1))) },
    { key: 'swInfoField3', header: 'INFO CODE', cell: codeCell },
    { key: 'swInfoField4', header: 'INFO TEXT', cell: textCell('swInfoField4') },
    { key: 'swInfoField5', header: 'INFO MSR', cell: textCell('swInfoField5', zeroHint) },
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
      {noRodtepRow && <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground tw:normal-case">{noRodtepRow}</p>}
      {problems.length > 0 && (
        <ul role="alert" className="tw:m-0 tw:list-none tw:rounded-sm tw:border tw:border-destructive/40 tw:bg-destructive/5 tw:px-2 tw:py-1 tw:text-[12px] tw:text-destructive">
          {problems.map((problem) => <li key={problem}>{problem}</li>)}
        </ul>
      )}
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <Label>No. Of Rows</Label>
        <NumberInput decimals={0} maxLength={2} className="tw:w-[50px]" value={String(newRowCount)}
          onValueChange={(count) => setNewRowCount(Math.min(MAX_NEW_ROWS, parseInt(count, 10) || 1))} />
        <Button variant="default" title="Under the ticked row, or at the end when no row is ticked" onClick={addRows}>Insert Multiple</Button>
        <Button variant="destructive" title="Removes the ticked rows" onClick={removeTickedRows}>x Remove Row</Button>
      </div>
    </Modal>
  );
}
