import { Plus, Trash2 } from 'lucide-react';
import { Button, ComboInput, Field, FieldGrid, Input, NumberInput, SelectBox } from '@/components/ui';
import { cn } from '@/lib/utils';
import { pairOptions } from '../salesFormat';
import { CheckField, FormSection, Muted } from '../salesWidgets';
import { competitorNames, isOn, NEW_LANE } from './customerModel';

const NONE = { clearable: true, clearLabel: '-', placeholder: '-' };
const LANE_STATUSES = [
  { value: 'OPEN', label: 'Open (not quoted)' },
  { value: 'QUOTED', label: 'Quoted' },
  { value: 'WON', label: 'Won' },
  { value: 'LOST', label: 'Lost' },
];

function LaneCard({ lane, meta, onChange, onRemove }) {
  const text = (field, props = {}) => <Input value={lane[field] || ''} onChange={(event) => onChange(field, event.target.value)} {...props} />;
  const upperText = (field, placeholder) => <Input value={lane[field] || ''} placeholder={placeholder} onChange={(event) => onChange(field, event.target.value.toUpperCase())} />;
  const number = (field) => <NumberInput value={lane[field]} onValueChange={(value) => onChange(field, value)} />;
  const select = (field, options, extra = NONE) => <SelectBox {...extra} value={lane[field] || ''} onValueChange={(value) => onChange(field, value)} options={options} />;
  const countryCodes = (meta.countries || []).map((country) => country.code);
  const service = lane.service || '';
  const currencies = ['INR', ...(meta.currencies || []).filter((currency) => currency !== 'INR')];

  return (
    <div className={cn('tw:mb-1.5 tw:rounded-md tw:border tw:border-border tw:p-2', isOn(lane.isActive) ? 'tw:bg-card' : 'tw:bg-muted')}>
      <FieldGrid>
        <Field label="Service" required>{select('service', pairOptions(meta.services))}</Field>
        <Field label="From (port / city)" required>{upperText('origin', 'DEL, INNSA1…')}</Field>
        <Field label="From country">{select('originCountry', countryCodes)}</Field>
        <Field label="To (port / city)" required>{upperText('destination', 'FRA, USNYC…')}</Field>
        <Field label="To country">{select('destinationCountry', countryCodes)}</Field>
        <Field label="Commodity">{text('commodity')}</Field>
        <Field label="HS code">{text('hsCode')}</Field>
        <Field label="Incoterm">{select('incoterm', meta.incoterms || [])}</Field>
        {/SEA/.test(service) && <Field label="Container" required={/FCL/.test(service)}>{select('containerType', meta.containerTypes || [])}</Field>}
        <Field label="Shipments / month">{number('shipmentsPerMonth')}</Field>
        <Field label="Volume / shipment">{number('volumePerShipment')}</Field>
        <Field label="Unit">{select('volumeUnit', pairOptions(meta.volumeUnits))}</Field>
        <Field label="Moved now by">
          <ComboInput options={competitorNames(meta)} value={lane.currentVendor || ''} onValueChange={(value) => onChange('currentVendor', value)} />
        </Field>
        <Field label="Their rate">{number('currentRate')}</Field>
        <Field label="Target rate">{number('targetRate')}</Field>
        <Field label="Currency">
          <SelectBox value={lane.rateCurrency || 'INR'} onValueChange={(value) => onChange('rateCurrency', value)} options={currencies} />
        </Field>
        <Field label="Rate per">{text('rateBasis', { placeholder: 'kg, container, shipment', 'data-allow-text': '' })}</Field>
        <Field label="Status">
          <SelectBox value={lane.status || 'OPEN'} onValueChange={(value) => onChange('status', value)} options={LANE_STATUSES} />
        </Field>
        <Field label="Remarks" span={2}>{text('remarks')}</Field>
        <CheckField label="Dangerous goods" checked={lane.isDg} onCheckedChange={(checked) => onChange('isDg', checked)} />
        <CheckField label="Temperature controlled" checked={lane.isTempControlled} onCheckedChange={(checked) => onChange('isTempControlled', checked)} />
        <CheckField label="Running" checked={isOn(lane.isActive)} onCheckedChange={(checked) => onChange('isActive', checked)} />
        <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
          <Button variant="destructive" onClick={onRemove}><Trash2 /> Remove</Button>
        </div>
      </FieldGrid>
    </div>
  );
}

export default function LanesSection({ customer, meta, setRow, addRow, removeRow }) {
  const lanes = customer.lanes || [];
  return (
    <FormSection title={`Lanes - what it ships (${lanes.length})`} actions={<Button onClick={() => addRow('lanes', NEW_LANE)}><Plus /> Lane</Button>}>
      {lanes.length === 0 && (
        <Muted className="tw:text-entry">
          No lane yet. A lane is a regular movement: service, from - to, commodity, how often and how much, who moves it now and at what rate.
        </Muted>
      )}
      {lanes.map((lane, index) => (
        <LaneCard key={index} lane={lane} meta={meta} onChange={(field, value) => setRow('lanes', index, field, value)} onRemove={() => removeRow('lanes', index)} />
      ))}
    </FormSection>
  );
}
