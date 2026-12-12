// The house waybill (HAWB) lines of a consol manifest, edited in place. A line customs has accepted keeps its HAWB
// number and cannot be removed here (that takes a Delete file); a deleted line stays in the list, greyed, as a record.
import { Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, Button, Checkbox, ComboInput, DataTable, DateInput, Input, SelectBox } from '@/components/ui';
import { newHouse } from './manifestConfig';

const SHIPMENT_TYPES = ['T', 'P', 'S'];
const LINE_STATE = {
  NEW: { label: 'Not filed', variant: 'warning' },
  FILED: { label: 'Filed', variant: 'success' },
  DELETED: { label: 'Deleted', variant: 'neutral' },
};
const lettersAndDigits = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
const portCode = (value) => value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
const wholeNumber = (value) => value.replace(/\D/g, '').slice(0, 8);
const weight = (value) => value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');

const NO_AIRPORTS = [];
const noProblem = () => '';

export default function HouseLines({ houses, onChange, deleteTicks, onToggleDelete, readOnly, airports = NO_AIRPORTS, airportProblem = noProblem }) {
  const setCell = (rowKey, field, value) => onChange(houses.map((house) => (house.rowKey === rowKey ? { ...house, [field]: value } : house)));
  const removeLine = (rowKey) => onChange(houses.filter((house) => house.rowKey !== rowKey));
  const isLocked = (house) => readOnly || house.state === 'DELETED';

  // the box of one column: what is typed is cleaned, and goes into that line
  const box = (field, clean, extra = {}) => function boxOfLine(house) {
    return (
      <Input
        value={house[field] ?? ''}
        disabled={isLocked(house) || (field === 'hawbNo' && house.state === 'FILED')}
        onChange={(event) => setCell(house.rowKey, field, clean ? clean(event.target.value) : event.target.value)}
        {...extra}
      />
    );
  };

  // an airport box: offers the Airport master while one types; a code the master does not know gets an amber edge
  const airportBox = (field) => function airportOfLine(house) {
    const problem = airportProblem(house[field]);
    return (
      <ComboInput
        upper
        options={airports}
        value={house[field] ?? ''}
        disabled={isLocked(house)}
        title={problem || undefined}
        className={cn(problem && 'tw:[&_input]:border-warning')}
        listClassName="tw:min-w-56"
        onValueChange={(value) => setCell(house.rowKey, field, portCode(value))}
      />
    );
  };

  const columns = [
    { key: 'lineNo', header: '#', width: 30, align: 'center', cell: (house, index) => index + 1 },
    { key: 'hawbNo', header: 'HAWB no', width: 130, cell: box('hawbNo', lettersAndDigits, { maxLength: 20 }) },
    { key: 'hawbDate', header: 'HAWB date', width: 112, cell: (house) => <DateInput value={house.hawbDate} disabled={isLocked(house)} onValueChange={(value) => setCell(house.rowKey, 'hawbDate', value)} /> },
    { key: 'originPort', header: 'Origin', width: 62, cell: airportBox('originPort') },
    { key: 'destinationPort', header: 'Dest', width: 62, cell: airportBox('destinationPort') },
    { key: 'shipmentType', header: 'Type', width: 62, cell: (house) => <SelectBox value={house.shipmentType || 'T'} disabled={isLocked(house)} onValueChange={(value) => setCell(house.rowKey, 'shipmentType', value)} options={SHIPMENT_TYPES} /> },
    { key: 'totalPackages', header: 'Pkgs', width: 72, align: 'right', cell: box('totalPackages', wholeNumber, { inputMode: 'numeric', className: 'tw:text-right' }) },
    { key: 'grossWeight', header: 'Gross wt (kg)', width: 96, align: 'right', cell: box('grossWeight', weight, { inputMode: 'decimal', className: 'tw:text-right' }) },
    { key: 'itemDescription', header: 'Description (30)', cell: box('itemDescription', (value) => value.toUpperCase(), { maxLength: 30 }) },
    { key: 'docketNo', header: 'Docket', width: 110, cell: (house) => <span className="tw:text-muted-foreground">{house.docketNo || 'typed by hand'}</span> },
    { key: 'state', header: 'Customs', width: 84, align: 'center', cell: (house) => {
      const state = LINE_STATE[house.state] || LINE_STATE.NEW;
      return <Badge variant={house.needsAmend ? 'info' : state.variant}>{house.needsAmend ? 'Changed' : state.label}</Badge>;
    } },
    { key: 'act', header: onToggleDelete ? 'Delete' : '', width: 54, align: 'center', cell: (house) => {
      if (house.state === 'NEW' && !readOnly) return <Button variant="ghost" size="icon-sm" className="tw:text-destructive" title="Remove this line" aria-label="Remove this line" onClick={() => removeLine(house.rowKey)}><Trash2 /></Button>;
      if (house.state === 'FILED' && onToggleDelete) return <Checkbox aria-label={`Put HAWB ${house.hawbNo} in the Delete file`} checked={deleteTicks.includes(house.id)} onCheckedChange={() => onToggleDelete(house.id)} />;
      return null;
    } },
  ];

  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5">
      <DataTable
        columns={columns}
        rows={houses}
        rowKey="rowKey"
        stickyHeader={false}
        mobileCards={false}
        rowClassName={(house) => cn(house.state === 'DELETED' && 'tw:opacity-50')}
        emptyText="No HAWB line yet. Fetch them from the Import Air dockets of this MAWB, or add a line."
        containerClassName="tw:rounded-md tw:border tw:border-border"
      />
      {!readOnly && (
        <div>
          <Button onClick={() => onChange([...houses, newHouse()])}><Plus /> Add line</Button>
        </div>
      )}
    </div>
  );
}
