import { Fragment } from 'react';
import { MapPin, Plus } from 'lucide-react';
import { Button, Field, FieldGrid, Input } from '@/components/ui';
import { AwbCard } from '../awbParts';

const RoutingBox = ({ label, filled }) => (
  <Field label={label}>
    <Input data-allow-text className={filled ? 'tw:bg-muted' : undefined} />
  </Field>
);

export default function RoutingSection({ ctx }) {
  const { routingStops, setRoutingStops } = ctx;
  return (
    <AwbCard icon={MapPin} title="Routing Details">
      <FieldGrid>
        {routingStops.map((stop, index) => (
          <Fragment key={index}>
            <RoutingBox label="Carrier" />
            <RoutingBox label="Destination" filled />
          </Fragment>
        ))}
        <RoutingBox label="Origin" filled />
        <RoutingBox label="Carrier" />
        <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
          <Button variant="default" size="icon" aria-label="Add a routing stop" className="tw:rounded-full" onClick={() => setRoutingStops([...routingStops, {}])}>
            <Plus className="tw:size-4" />
          </Button>
        </div>
        <RoutingBox label="Destination" filled />
      </FieldGrid>
    </AwbCard>
  );
}
