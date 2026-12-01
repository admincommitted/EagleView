import { Box } from 'lucide-react';
import { Button, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import { AwbCard, FormCombo, UnitInput } from '../awbParts';
import { codeOptions } from '../awbFormat';

const SHIPMENT_TYPES = ['Loose', 'ULD'];
const WEIGHT_UNITS = ['kg', 'lbs', 'ton'];
const VOLUME_UNITS = ['cbm', 'cc', 'cft', 'cin', 'cyd'];

function HeaderControls({ ctx }) {
  const { shipmentType, setShipmentType, weightUnit, setWeightUnit, volumeUnit, setVolumeUnit } = ctx;
  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-4 tw:text-[13px] tw:font-normal">
      <div className="tw:flex tw:gap-1" role="radiogroup" aria-label="Shipment type">
        {SHIPMENT_TYPES.map((type) => (
          <Button key={type} role="radio" aria-checked={shipmentType === type} variant={shipmentType === type ? 'default' : 'outline'} onClick={() => setShipmentType(type)}>
            {type}
          </Button>
        ))}
      </div>
      <div className="tw:flex tw:items-center tw:gap-2 tw:text-primary">
        <span>Units:</span>
        <SelectBox options={WEIGHT_UNITS} value={weightUnit} onValueChange={setWeightUnit} className="tw:w-[70px] tw:normal-case" />
        <SelectBox options={VOLUME_UNITS} value={volumeUnit} onValueChange={setVolumeUnit} className="tw:w-[75px] tw:normal-case" />
      </div>
    </div>
  );
}

export default function ShipmentDescriptionSection({ ctx }) {
  const { register, sphList, weightUnit, volumeUnit, totalVolume, chargeableWeight, setShowDimsModal } = ctx;
  return (
    <AwbCard
      icon={Box}
      title={<>Shipment Description: <span className="tw:font-normal tw:text-foreground">General Cargo</span></>}
      actions={<HeaderControls ctx={ctx} />}
    >
      <FieldGrid>
        <Field label="SHC">
          <FormCombo ctx={ctx} name="natureOfGoodsSHC" options={codeOptions(sphList, 'description')} upper placeholder="--" />
        </Field>
        <Field label="Nature of Goods" required><Input data-allow-text required {...register('natureOfGoods')} /></Field>
        <Field label="Harmonised Commodity Code"><Input data-allow-text /></Field>
        <Field label="Pieces" required><Input required {...register('pieces')} /></Field>
        <Field label="Weight" required><UnitInput unit={weightUnit} required {...register('weight')} /></Field>
        <Field label="Volume">
          <UnitInput unit={volumeUnit} {...register('volume')} value={totalVolume ? totalVolume.toFixed(3) : ''} readOnly />
        </Field>
        <Field label="SLAC Pieces"><Input /></Field>
        <Field label="Chargeable Weight">
          <UnitInput unit={weightUnit} value={chargeableWeight || ''} readOnly title="Higher of weight and volumetric weight (IATA 6000 cm3/kg), rounded up to 0.5 kg" />
        </Field>
        <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
          <Button variant="link" className="tw:justify-start tw:font-bold tw:text-destructive" onClick={() => setShowDimsModal(true)}>View/Edit Dims.</Button>
        </div>
      </FieldGrid>
    </AwbCard>
  );
}
