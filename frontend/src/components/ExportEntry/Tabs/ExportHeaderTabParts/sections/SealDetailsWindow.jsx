import toast from 'react-hot-toast';
import { GridEntryModal } from '@/components/JobEntry/Tabs/JobHeaderTabParts/sections/GridEntryModal';
import { editColumn, removeColumn } from '@/components/JobEntry/Tabs/JobHeaderTabParts/sections/rowActionColumns';
import { cleanTyped, numberColumn, useRowEditor, WindowFooter } from './ContainerPackingWindows';

// Seal Details of the SB Header, the window iCAFFE opens when Seal Type is A or S: who examined and sealed the
// goods (examining and supervising officer, commissionerate, division, range), the seal number, and two Y/N answers.
// The rows are kept with the job (exportData.sealRows) and have the names the EOU Detail rows use for the same boxes.
// They are not written to the Shipping Bill file: ICEGATE's SB format has these boxes only under EOU Detail
// (Scheme > EOU), where an EOU's examination is entered with its IEC.

export const SEAL_TYPES_WITH_DETAILS = ['A', 'S'];
export const sealTypeHasDetails = (sealType) => SEAL_TYPES_WITH_DETAILS.includes(String(sealType || '').toUpperCase());

const EMPTY_SEAL = {
  examinerName: '', examDate: '', examinerDesig: '', supervisorName: '', supervisorDesig: '',
  commissionerate: '', division: '', range: '', sealNo: '', sample: '', itemValueVerified: '',
};

// the lengths of iCAFFE's boxes; names and designations go in capitals, as iCAFFE keeps them
const SEAL_BOX_RULES = {
  examinerName: { upper: true, max: 30 }, examinerDesig: { upper: true, max: 30 },
  supervisorName: { upper: true, max: 30 }, supervisorDesig: { upper: true, max: 30 },
  commissionerate: { upper: true, max: 20 }, division: { upper: true, max: 20 }, range: { upper: true, max: 20 },
  sealNo: { upper: true, max: 100 },
};

const YES_NO = [{ value: 'Y', label: 'Y - Yes' }, { value: 'N', label: 'N - No' }];

const SEAL_FIELD_ROWS = [
  [
    { name: 'examinerName', label: 'Examining Off. Name', required: true, className: 'tw:md:flex-[2]' },
    { name: 'examDate', label: 'Examination Date', kind: 'date', required: true },
    { name: 'examinerDesig', label: 'Examining Off. Desig', className: 'tw:md:flex-[2]' },
  ],
  [
    { name: 'supervisorName', label: 'Supervising Off. Name', className: 'tw:md:flex-[2]' },
    { name: 'supervisorDesig', label: 'Supervising Off. Desig', className: 'tw:md:flex-[2]' },
    { name: 'commissionerate', label: 'Commissionerate' },
  ],
  [
    { name: 'division', label: 'Division' },
    { name: 'range', label: 'Range' },
    { name: 'sealNo', label: 'Seal No', className: 'tw:md:flex-[2]' },
    { name: 'sample', label: 'Sample Forwarded', kind: 'select', options: YES_NO },
    { name: 'itemValueVerified', label: 'Verified by Exam. Off.', kind: 'select', options: YES_NO },
  ],
];

const dayText = (value) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : String(value || '');
};

const SEAL_COLUMNS = [
  numberColumn,
  { key: 'examDate', header: 'Exam. Date', cell: (row) => dayText(row.examDate) },
  { key: 'examinerName', header: 'Examining Off.', cell: (row) => [row.examinerName, row.examinerDesig].filter(Boolean).join(', ') },
  { key: 'supervisorName', header: 'Supervising Off.', cell: (row) => [row.supervisorName, row.supervisorDesig].filter(Boolean).join(', ') || '-' },
  { key: 'place', header: 'Comm. / Div. / Range', cell: (row) => [row.commissionerate, row.division, row.range].filter(Boolean).join(' / ') || '-' },
  { key: 'sealNo', header: 'Seal No', cell: (row) => row.sealNo || '-' },
  { key: 'sample', header: 'Sample', cell: (row) => row.sample || '-' },
  { key: 'itemValueVerified', header: 'Verified', cell: (row) => row.itemValueVerified || '-' },
];

export default function SealDetailsWindow({ open, onClose, list, onSave, sealType }) {
  const editor = useRowEditor(open, list, EMPTY_SEAL);
  const { rows, form, setForm, editIndex } = editor;

  // iCAFFE asks for these two before a row is added
  const addOrUpdate = () => {
    if (!form.examDate) { toast.error('Enter the Examination Date'); return; }
    if (!String(form.examinerName || '').trim()) { toast.error('Enter the name of the Examining Officer'); return; }
    editor.putRow(Object.fromEntries(Object.entries(form).map(([name, value]) => [name, String(value ?? '').trim()])));
  };

  return (
    <GridEntryModal
      open={open} title={`Seal Details${sealType ? ` (Seal Type ${sealType})` : ''}`} width={920} onClose={onClose}
      footer={(
        <WindowFooter
          summary={`${rows.length} row(s)`}
          note="Kept with the job. These boxes are not part of the Shipping Bill file; an EOU's examination goes in Scheme > EOU."
          editing={editIndex >= 0} onClearForm={editor.resetForm} onCancel={onClose} onOk={() => onSave(rows)}
        />
      )}
      fieldRows={SEAL_FIELD_ROWS} values={form}
      onFieldChange={(name, value) => setForm((current) => ({ ...current, [name]: cleanTyped(SEAL_BOX_RULES[name], value) }))}
      addLabel={editIndex >= 0 ? 'Update' : 'Add'} onAdd={addOrUpdate}
      columns={[...SEAL_COLUMNS, editColumn(editor.editRow), removeColumn(editor.removeRow)]} rows={rows} selectedKey={editIndex >= 0 ? editIndex : undefined}
      emptyText="No seal row yet." gridClassName="tw:min-h-[120px] tw:max-h-[260px]"
    />
  );
}
