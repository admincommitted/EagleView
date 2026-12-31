import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { BatteryMedium, Clock, Gauge, MapPin, Play, Route, Timer } from 'lucide-react';
import { Marker } from 'react-leaflet';
import { cn } from '@/lib/utils';
import { batteryTextClass, statusMarkerColor } from '../agentStatus';
import { formatDayTime, formatDuration, formatTime } from '../route';
import Fact from './Fact';
import PlaceName, { PlaceNameSkeleton } from './PlaceName';
import StatusBadge from './StatusBadge';

const ROLE_EMOJI = { 'fleet driver': '🚚', 'doc collection': '🛵', 'customs clerk': '📋', 'airport runner': '✈️' };

/** Where the picked agent is, since when we know it, and his duty of today. */
function AgentCard({ agent, route }) {
  const name = route.isToday ? route.places.at(-1)?.name : undefined;
  const isDutyKnown = route.isToday && !route.loading;
  const hasDuty = isDutyKnown && route.duties.length > 0;
  return (
    <div className="tw:flex tw:w-[264px] tw:flex-col tw:gap-1 tw:rounded-xl tw:border tw:border-border tw:bg-card tw:px-3 tw:py-2 tw:shadow-lg">
      <div className="tw:flex tw:items-center tw:justify-between tw:gap-2">
        <b className="tw:truncate tw:text-[13px] tw:text-foreground">{agent.name}</b>
        <StatusBadge status={agent.status} />
      </div>
      <div className="tw:flex tw:items-start tw:gap-1.5 tw:text-[13px] tw:leading-[18px]">
        <MapPin className="tw:mt-0.5 tw:size-3.5 tw:shrink-0 tw:text-primary" />
        {route.loading ? <PlaceNameSkeleton /> : <PlaceName place={{ lat: agent.lat, lng: agent.lng, name }} className="tw:line-clamp-2" />}
      </div>
      <Fact icon={Clock} value={agent.lastSeenAt ? `${formatDayTime(agent.lastSeenAt)} · ${agent.lastSeen}` : agent.lastSeen} />
      <div className="tw:grid tw:grid-cols-[1fr_auto] tw:gap-x-2 tw:gap-y-1 tw:border-t tw:border-border tw:pt-1.5">
        {isDutyKnown ? <Fact label={hasDuty ? 'On duty' : 'No duty today'} icon={Timer} value={hasDuty && formatDuration(route.dutyMs)} /> : <Fact label="Speed" icon={Gauge} value={agent.speed} />}
        <Fact icon={BatteryMedium} iconClass={batteryTextClass(agent.battery)} value={`${agent.battery}%`} />
        {hasDuty && (
          <>
            <Fact label="Started" icon={Play} value={formatTime(route.duties[0].from)} />
            <Fact icon={Route} value={`${route.km.toFixed(1)} km`} />
          </>
        )}
      </div>
    </div>
  );
}

function AgentDot({ agent, isSelected }) {
  return (
    <div className="tw:relative tw:flex tw:size-7 tw:items-center tw:justify-center tw:rounded-full tw:border-[3px] tw:border-white tw:text-[14px]" style={{ background: statusMarkerColor(agent.status) }}>
      {ROLE_EMOJI[agent.role?.toLowerCase()] || '👤'}
      {isSelected && <div className="tw:absolute tw:-inset-2 tw:rounded-full tw:bg-sky-500/40" style={{ animation: 'ping 1.5s infinite' }} />}
    </div>
  );
}

/** An agent on the map: his name, or the card with where he is when he is picked. */
export default function AgentMarker({ agent, route, isSelected, onSelect }) {
  // Leaflet places this element on the map, React draws what is in it
  const [element] = useState(() => document.createElement('div'));
  const icon = useMemo(() => new L.divIcon({ className: 'custom-leaflet-icon agent-marker', html: element, iconSize: [0, 0], iconAnchor: [0, 0] }), [element]);
  return (
    <>
      <Marker position={[agent.lat, agent.lng]} icon={icon} zIndexOffset={isSelected ? 1000 : 0} eventHandlers={{ click: () => onSelect(agent.id) }} />
      {createPortal(
        <div className={cn('tw:flex tw:w-max tw:-translate-x-1/2 tw:-translate-y-full tw:flex-col tw:items-center tw:gap-1', isSelected && 'tw:gap-2')}>
          {isSelected
            ? <AgentCard agent={agent} route={route} />
            : <div className="tw:rounded-xl tw:border tw:border-input tw:bg-white tw:px-2 tw:py-1 tw:text-[12px] tw:font-bold tw:text-slate-900">{agent.name}</div>}
          <AgentDot agent={agent} isSelected={isSelected} />
        </div>,
        element,
      )}
    </>
  );
}
