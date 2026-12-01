import { Badge, DateInput, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import { CheckField, Panel } from './layout';
import { MasterLookup } from './MasterLookup';
import { blankable, valueProps } from './formBindings';
import { OPTIONS, stageVariant } from './shipmentForm';

export default function ShipmentOptionPanel({ form }) {
  const { shipment, shipmentId, nextNo, meta, isAir, branch, setValue } = form;
  const title = (
    <span className="tw:inline-flex tw:items-center tw:gap-1.5">
      Shipment Option
      {shipmentId && <Badge variant={stageVariant(shipment.stage)}>{shipment.stage || 'Register'}</Badge>}
      {shipment.currentStatus && <Badge variant="neutral">{shipment.currentStatus}</Badge>}
    </span>
  );
  const branchOptions = (meta?.branches || []).map((row) => ({ value: row.code, label: `${row.code} - ${row.name}` }));

  return (
    <Panel title={title}>
      <FieldGrid>
        <Field label="Docket No"><Input readOnly value={shipmentId ? shipment.docketNo : nextNo ? nextNo + ' (on Save)' : ''} /></Field>
        <Field label="Docket Date" required><DateInput {...valueProps(form, 'docketDate')} /></Field>
        <Field label="Clearance Date"><DateInput {...valueProps(form, 'clearanceDate')} /></Field>
        <Field label="Job Type" required><SelectBox {...blankable} required={!shipment.jobType} {...valueProps(form, 'jobType')} options={OPTIONS.jobType} /></Field>
        <Field label="Shipment Type"><SelectBox {...valueProps(form, 'shipmentType')} options={OPTIONS.shipmentType} /></Field>
        <Field label="Type"><SelectBox {...valueProps(form, 'houseType')} options={OPTIONS.houseType} /></Field>
        <Field label="Cargo Type"><SelectBox {...valueProps(form, 'cargoType')} options={OPTIONS.cargoType} /></Field>
        <Field label={(isAir ? 'HAWB' : 'HBL') + ' Nature'}><SelectBox {...valueProps(form, 'freightTerm')} options={OPTIONS.freightTerm} /></Field>
        <Field label="Branch">
          <SelectBox value={branch} onValueChange={(value) => setValue('branchCode', value)} disabled={Boolean(shipmentId)} options={branchOptions} />
        </Field>
        <Field label="Mode"><SelectBox {...blankable} {...valueProps(form, 'nomination')} options={OPTIONS.nomination} /></Field>
        <Field label="Shipment Term"><SelectBox {...blankable} {...valueProps(form, 'shipmentTerm')} options={OPTIONS.shipmentTerm} /></Field>
        <Field label="EDI Job No (customs)">
          <MasterLookup what="edijob" value={shipment.ediJobNo} onText={(text) => setValue('ediJobNo', text)} onPick={(job) => setValue('ediJobNo', job.code)} placeholder="map to the BE / SB job" />
        </Field>
        <CheckField label="Customs Clearance Only" checked={shipment.customsOnly} onCheckedChange={(checked) => setValue('customsOnly', checked)} />
      </FieldGrid>
    </Panel>
  );
}
