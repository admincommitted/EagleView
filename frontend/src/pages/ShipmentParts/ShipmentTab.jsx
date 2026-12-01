import { useMemo } from 'react';
import ShipmentOptionPanel from './ShipmentOptionPanel';
import PartyPanel from './PartyPanel';
import { GoodsPanel, PortPanel, ShipmentDetailsPanel, TransportPanel } from './CargoPanels';
import { ContainersPanel, DimensionsPanel } from './PackingPanels';
import OtherDetailsPanel from './OtherDetailsPanel';
import ShipmentActionBar from './ShipmentActionBar';
import { cubicMetres, volumeWeight } from './shipmentForm';

export default function ShipmentTab({ form }) {
  const { dimensions } = form.shipment;
  const weight = useMemo(() => volumeWeight(dimensions), [dimensions]);
  const volume = useMemo(() => cubicMetres(dimensions), [dimensions]);

  return (
    <>
      <ShipmentOptionPanel form={form} />
      <PartyPanel form={form} />
      <ShipmentDetailsPanel form={form} />
      <GoodsPanel form={form} volumeWeight={weight} cubicMetres={volume} />
      <TransportPanel form={form} />
      <PortPanel form={form} />
      {form.isAir ? <DimensionsPanel form={form} volumeWeight={weight} cubicMetres={volume} /> : <ContainersPanel form={form} />}
      <OtherDetailsPanel form={form} />
      <ShipmentActionBar form={form} />
    </>
  );
}
