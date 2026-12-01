import { ArrowDown, ArrowUp, Database, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Field, FieldGrid, Input } from '@/components/ui';

const isManualField = (column) => column.field.startsWith('custom_');

// one DSR column: move buttons, its three boxes on the field grid, remove button
function ColumnRow({ column, index, isLast, onMoveColumn, onUpdateColumn, onRemoveColumn }) {
  return (
    <div className="tw:flex tw:items-start tw:gap-2 tw:rounded-md tw:border tw:border-slate-200 tw:bg-white tw:px-3 tw:py-2">
      <div className="tw:flex tw:flex-col tw:gap-0.5">
        <Button variant="ghost" size="icon" title="Move up" disabled={index === 0} onClick={() => onMoveColumn(index, -1)}><ArrowUp className="tw:size-4" /></Button>
        <Button variant="ghost" size="icon" title="Move down" disabled={isLast} onClick={() => onMoveColumn(index, 1)}><ArrowDown className="tw:size-4" /></Button>
      </div>

      <FieldGrid className="tw:min-w-0 tw:flex-1">
        <Field label="Display Header Name (Editable)">
          <Input data-allow-text="" className="tw:font-semibold tw:text-slate-900" value={column.header} onChange={(event) => onUpdateColumn(column.id, 'header', event.target.value)} />
        </Field>

        <Field label="Database Field Mapping">
          <Input readOnly title={column.field} className={cn('tw:text-xs tw:text-slate-700', isManualField(column) && 'tw:text-amber-700')}
            value={isManualField(column) ? '✏️ USER DEFINED MANUAL FIELD' : `🔗 ${column.field}`} />
        </Field>

        <Field label="Formula / Default Value">
          <Input data-allow-text="" className="tw:font-mono tw:text-xs tw:text-slate-900" placeholder="e.g. =C2*0.18 or leave blank"
            value={column.formula || ''} onChange={(event) => onUpdateColumn(column.id, 'formula', event.target.value)} />
        </Field>
      </FieldGrid>

      <div className="tw:flex tw:items-center tw:pt-2">
        <Button variant="destructive" size="icon" className="tw:size-8" title="Remove Column" onClick={() => onRemoveColumn(column.id)}><Trash2 className="tw:size-[18px]" /></Button>
      </div>
    </div>
  );
}

export default function SelectedColumnsSection({ columns, onOpenFieldSelector, onAddColumn, onMoveColumn, onUpdateColumn, onRemoveColumn }) {
  return (
    <div>
      <div className="tw:mt-6 tw:mb-4 tw:flex tw:flex-col tw:gap-2 tw:md:flex-row tw:md:items-center tw:md:justify-between">
        <h3 className="tw:m-0 tw:text-[15px] tw:text-slate-800">Selected DSR Columns ({columns.length})</h3>
        <div className="tw:flex tw:flex-wrap tw:gap-2">
          <Button variant="default" size="lg" className="tw:text-xs" onClick={onOpenFieldSelector}><Database /> Select DB Fields</Button>
          <Button variant="secondary" size="lg" className="tw:text-xs" onClick={onAddColumn}><Plus /> Add Manual Field</Button>
        </div>
      </div>

      <div className="tw:flex tw:flex-col tw:gap-2">
        {columns.length === 0 ? (
          <div className="tw:rounded-lg tw:border tw:border-dashed tw:border-slate-300 tw:bg-slate-50 tw:p-6 tw:text-center tw:text-slate-500 tw:md:p-12">
            No columns selected. Click "Select DB Fields" to pick from the database, or "Add Manual Field" to create your own editable column.
          </div>
        ) : (
          columns.map((column, index) => (
            <ColumnRow
              key={column.id}
              column={column}
              index={index}
              isLast={index === columns.length - 1}
              onMoveColumn={onMoveColumn}
              onUpdateColumn={onUpdateColumn}
              onRemoveColumn={onRemoveColumn}
            />
          ))
        )}
      </div>
    </div>
  );
}
