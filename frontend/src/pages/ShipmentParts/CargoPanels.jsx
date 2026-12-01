import { useState } from 'react';
import { Package } from 'lucide-react';
import { Button, DateInput, Field, FieldGrid, gridSpan, Input, NumberInput, SelectBox } from '@/components/ui';
import { cn } from '@/lib/utils';
import { CheckField, Panel } from './layout';
import { MasterLookup } from './MasterLookup';
import SubPackages from './SubPackages';
import { blankable, textProps, valueProps } from './formBindings';
import { OPTIONS, toNumber } from './shipmentForm';

const codeAndName = (record) => record.code + ' - ' + record.name;

export function ShipmentDetailsPanel({ form }) {
  const { shipment, isImport, isAir, labels, setValue, setShipment } = form;
  const masterRequired = !shipment.customsOnly;
  const pickCarrier = (carrier) => setShipment((current) => ({
    ...current,
    carrier: carrier.name,
    ...(isAir && carrier.prefix && !current.mawbNo && { mawbNo: carrier.prefix + '-' }),
  }));

  return (
    <Panel title="Shipment Details">
      <FieldGrid>
        <Field label={labels.master + ' No.'} required={masterRequired}>
          <Input {...textProps(form, 'mawbNo', { upper: true })} required={masterRequired && !shipment.mawbNo} placeholder={isAir ? '176-12345675' : 'MBL NO'} />
        </Field>
        <Field label={labels.master + ' Date'}><DateInput {...valueProps(form, 'mawbDate')} /></Field>
        <Field label="PO NO."><Input {...textProps(form, 'poNo')} /></Field>
        <Field label={labels.house + ' No'}><Input {...textProps(form, 'hawbNo', { upper: true })} /></Field>
        <Field label={labels.house + ' Date'}><DateInput {...valueProps(form, 'hawbDate')} /></Field>
        <Field label="Segment"><Input {...textProps(form, 'data.segment')} /></Field>
        <Field label={labels.carrier}>
          <MasterLookup what={isAir ? 'airline' : 'line'} value={shipment.carrier} onText={(name) => setValue('carrier', name)} onPick={pickCarrier} />
        </Field>
        {isImport ? (
          <>
            <Field label="DO No"><Input {...textProps(form, 'data.doNo')} /></Field>
            <Field label="DO Date"><DateInput {...valueProps(form, 'data.doDate')} /></Field>
          </>
        ) : (
          <>
            <Field label="Cut-off"><Input type="datetime-local" {...textProps(form, 'data.cutOff')} /></Field>
            <Field label="Stuffing At">
              <MasterLookup what="warehouse" value={shipment.data.stuffAt} upper onText={(text) => setValue('data.stuffAt', text)} onPick={(warehouse) => setValue('data.stuffAt', codeAndName(warehouse))} placeholder="CFS / warehouse" />
            </Field>
          </>
        )}
        <Field label="LR No."><Input {...textProps(form, 'data.lrNo')} /></Field>
        <Field label="LR No. Date"><DateInput {...valueProps(form, 'data.lrDate')} /></Field>
        <Field label="GRN No."><Input {...textProps(form, 'data.grnNo')} /></Field>
        {isImport && (
          <CheckField label={'DO Collected ' + (isAir ? 'AirLine' : 'Line')} checked={shipment.data.doCollected} onCheckedChange={(checked) => setValue('data.doCollected', checked)} />
        )}
      </FieldGrid>
    </Panel>
  );
}

export function GoodsPanel({ form, volumeWeight, cubicMetres }) {
  const { shipment, isAir, setValue, setShipment } = form;
  const [showSubPackages, setShowSubPackages] = useState(false);
  const subPackages = shipment.data.subPkgs || [];
  const subPackagesText = subPackages.length ? ' (' + subPackages.map((row) => row.pkgs + ' ' + row.unit).join(' + ') + ')' : '';

  const changeSubPackages = (rows) => setShipment((current) => ({
    ...current,
    data: { ...current.data, subPkgs: rows },
    ...(rows.length && {
      pkgs: String(rows.reduce((total, row) => total + toNumber(row.pkgs), 0)),
      pkgUnit: rows.length === 1 ? rows[0].unit : 'PKG',
    }),
  }));

  return (
    <Panel title="Goods Details">
      <FieldGrid>
        <Field label="No. Of Pkgs.">
          <NumberInput {...valueProps(form, 'pkgs')} />
          <Button
            size="icon-sm"
            className={cn(subPackages.length && 'tw:bg-primary/10')}
            title={'Sub Pkgs - package break-up' + subPackagesText}
            onClick={() => setShowSubPackages((shown) => !shown)}
          >
            <Package className="tw:size-3" />
          </Button>
        </Field>
        <Field label="Unit">
          <MasterLookup what="uqc" value={shipment.pkgUnit} upper onText={(text) => setValue('pkgUnit', text)} onPick={(unit) => setValue('pkgUnit', unit.code)} />
        </Field>
        <Field label="Gross Weight"><NumberInput {...valueProps(form, 'grossWeight')} /></Field>
        <Field label="Unit">
          <MasterLookup what="uqc" value={shipment.data.grossUnit} upper onText={(text) => setValue('data.grossUnit', text)} onPick={(unit) => setValue('data.grossUnit', unit.code)} />
        </Field>
        <Field label="Net Weight"><NumberInput {...valueProps(form, 'data.netWeight')} /></Field>
        {isAir ? (
          <Field label={'Chargable Wt.' + (volumeWeight ? ' (vol ' + volumeWeight + ')' : '')}>
            <NumberInput {...valueProps(form, 'chargeableWeight')} placeholder={volumeWeight ? String(Math.max(volumeWeight, toNumber(shipment.grossWeight))) : ''} />
          </Field>
        ) : (
          <Field label="Volume (CBM)"><NumberInput {...valueProps(form, 'volume')} placeholder={cubicMetres ? String(cubicMetres) : ''} /></Field>
        )}
        <Field label="Goods Type"><SelectBox {...blankable} {...valueProps(form, 'data.goodsType')} options={OPTIONS.goodsType} /></Field>
        <Field label="Goods Desc" span={3}><Input {...textProps(form, 'goodsDesc')} /></Field>
        <Field label="Marks & Nos" span={5}><Input {...textProps(form, 'data.marks')} /></Field>
        {showSubPackages && (
          <div className={gridSpan(5)}>
            <SubPackages rows={subPackages} total={shipment.pkgs} onChange={changeSubPackages} onClose={() => setShowSubPackages(false)} />
          </div>
        )}
      </FieldGrid>
    </Panel>
  );
}

export function TransportPanel({ form }) {
  const { shipment, isImport, isAir, labels, setValue } = form;
  return (
    <Panel title={isAir ? 'Flight Details' : 'Vessel Details'}>
      <FieldGrid>
        <Field label={labels.flightVessel}>
          {isAir
            ? <Input {...textProps(form, 'flightVessel', { upper: true })} placeholder="EK 512" />
            : <MasterLookup what="vessel" value={shipment.flightVessel} onText={(name) => setValue('flightVessel', name)} onPick={(vessel) => setValue('flightVessel', vessel.name)} />}
        </Field>
        {isAir ? (
          <Field label="2nd Carrier">
            <MasterLookup what="airline" value={shipment.data.carrier2} upper noAdd onText={(text) => setValue('data.carrier2', text)} onPick={(airline) => setValue('data.carrier2', airline.code || airline.name)} />
          </Field>
        ) : (
          <Field label="Voyage"><Input {...textProps(form, 'voyage', { upper: true })} /></Field>
        )}
        <Field label="ETD"><DateInput {...valueProps(form, 'etd')} /></Field>
        <Field label="ETA"><DateInput {...valueProps(form, 'eta')} /></Field>
        <Field label={labels.manifest + ' No.'}><Input {...textProps(form, 'igmNo', { upper: true })} /></Field>
        <Field label={labels.manifest + ' Date'}><DateInput {...valueProps(form, 'igmDate')} /></Field>
        {isImport
          ? <Field label="Inward Date"><DateInput {...valueProps(form, 'data.inwardDate')} /></Field>
          : <Field label="SOB Date"><DateInput {...valueProps(form, 'data.sobDate')} /></Field>}
        <Field label={isAir ? 'Rotation No' : 'Line / Rotation No'}><Input {...textProps(form, 'data.rotationNo')} /></Field>
        <Field label="ATD"><DateInput {...valueProps(form, 'data.atd')} /></Field>
        <Field label="ATA"><DateInput {...valueProps(form, 'data.ata')} /></Field>
        {isImport && <Field label="SOB Date"><DateInput {...valueProps(form, 'data.sobDate')} /></Field>}
      </FieldGrid>
    </Panel>
  );
}

function PortField({ form, label, path, what, required, placeholder }) {
  const value = form.getValue(path);
  return (
    <Field label={label} required={required}>
      <MasterLookup
        what={what}
        value={value}
        mandatory={required}
        upper
        placeholder={placeholder}
        onText={(text) => form.setValue(path, text)}
        onPick={(port) => form.setValue(path, codeAndName(port))}
      />
    </Field>
  );
}

export function PortPanel({ form }) {
  const { shipment, isImport, isAir } = form;
  const portKind = isAir ? 'airport' : 'port';
  const required = !shipment.customsOnly;
  return (
    <Panel title="Port Details">
      <FieldGrid>
        <PortField form={form} label="Origin Port" path="originPort" what={portKind} required={required} />
        <PortField form={form} label="Destination Port" path="destinationPort" what={portKind} required={required} />
        <PortField form={form} label={isImport ? 'Discharge Port' : 'Port of Loading'} path="dischargePort" what={portKind} />
        <PortField form={form} label="Clearance At" path="clearanceAt" what="port" />
        {isImport && <PortField form={form} label="Destuffing At" path="data.destuffAt" what="warehouse" placeholder="CFS / warehouse" />}
      </FieldGrid>
    </Panel>
  );
}
