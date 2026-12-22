import { useState } from 'react';
import toast from 'react-hot-toast';
import { removeColumn } from '../../JobHeaderTabParts/sections/rowActionColumns';
import { AddButton, EntryGridModal } from '../../ItemGridTabParts/sections/ItemPopupFields';

// iCAFFE's Hand Carriage details (Invoice > Hand Carriage = Y): who carries the goods by hand, as SW info rows of type
// HAC - the Hand Carry Id and / or the Hand Carry Warehouse. They are filed on every item of the invoice.
export const HAND_CARRIAGE_QUALIFIERS = [
  { value: 'HACID', label: 'HACID | Hand Carry Id' },
  { value: 'HACWH', label: 'HACWH | Hand Carry Warehouse' },
];
const MAX_TEXT = 100;
const EMPTY_ROW = { qualifier: '', text: '' };

export const handCarriageRowsOf = (invoice) => (Array.isArray(invoice?.handCarriageRows) ? invoice.handCarriageRows : []);

// what is wrong with an invoice's hand carriage, or '' (iCAFFE's check before the invoice is saved)
export function handCarriageProblem(invoice) {
  if (String(invoice?.handCarriage || '').trim().toUpperCase() !== 'Y') return '';
  const rows = handCarriageRowsOf(invoice);
  if (!rows.length) return "Hand-carriage passenger details are missing - fill them (Hand Carriage details) or set the Hand Carriage flag to 'N'";
  const seen = new Set();
  for (const [index, row] of rows.entries()) {
    const qualifier = String(row.qualifier || '').trim().toUpperCase();
    if (!qualifier) return `Hand Carriage: select Info Qualifier in row no ${index + 1}`;
    if (!String(row.text || '').trim()) return `Hand Carriage: enter Info Text in row no ${index + 1}`;
    if (seen.has(qualifier)) return `Hand Carriage: ${qualifier} is given twice - keep one row for it`;
    seen.add(qualifier);
  }
  return '';
}

const COLUMNS = [
  { key: 'qualifier', header: 'Info Qualifier', cell: (row) => (HAND_CARRIAGE_QUALIFIERS.find((option) => option.value === row.qualifier) || {}).label || row.qualifier },
  { key: 'text', header: 'Info Text' },
];

export default function HandCarriageModal({ open, rows, onChange, onClose }) {
  const [form, setForm] = useState(EMPTY_ROW);
  const boxes = [
    { key: 'qualifier', label: 'Info Qualifier', required: true, kind: 'select', options: HAND_CARRIAGE_QUALIFIERS },
    { key: 'text', label: 'Info Text', required: true, maxLength: MAX_TEXT, placeholder: 'Hand carry id / warehouse' },
  ];
  const addRow = () => {
    const row = { qualifier: String(form.qualifier || '').trim().toUpperCase(), text: String(form.text || '').trim() };
    if (!row.qualifier) { toast.error('Select the Info Qualifier'); return; }
    if (!row.text) { toast.error('Enter the Info Text'); return; }
    if (rows.some((existing) => existing.qualifier === row.qualifier)) { toast.error(`${row.qualifier} is already added - remove it first to change it`); return; }
    onChange([...rows, row]);
    setForm(EMPTY_ROW);
  };
  const removeRow = (index) => onChange(rows.filter((_, rowIndex) => rowIndex !== index));
  return (
    <EntryGridModal
      open={open} title="Hand Carriage Details" width={720} onClose={onClose} onOk={onClose}
      boxes={boxes} values={form} onChange={(key, value) => setForm((previous) => ({ ...previous, [key]: value }))}
      boxesClassName="tw:grid-cols-1 tw:md:grid-cols-2"
      actions={<AddButton variant="success" label="ADD" onClick={addRow} />}
      columns={[removeColumn((index) => removeRow(index)), ...COLUMNS]}
      rows={rows} emptyText="No hand carriage details added"
    />
  );
}
