import { ExternalLink, Gauge, MapPin, MapPinned, Play, Route, Square, Timer } from 'lucide-react';
import { Badge, Button, DateInput, InfoTip } from '@/components/ui';
import { cn } from '@/lib/utils';
import { NO_SIGNAL, OFFLINE } from '../agentStatus';
import { formatDuration, formatPeriod, formatPosition, formatTime } from '../route';
import { todayText } from '../useAgentRoute';
import Fact from './Fact';
import PlaceName from './PlaceName';

const EVENT_TEXTS = { start: 'Started', stop: '', end: 'Ended', latest: 'Here now', lastKnown: 'Last known place' };

/** "Started", "Stayed 26 min", "Ended · Stayed 15 min" */
const eventText = (look, stayMs) => [EVENT_TEXTS[look], stayMs > 0 && `Stayed ${formatDuration(stayMs)}`].filter(Boolean).join(' · ');

const mapsLink = ({ lat, lng }) => `https://www.google.com/maps?q=${lat},${lng}`;

function EventRow({ event, look, isFocused, onFocus }) {
  return (
    <li className="tw:group tw:flex tw:items-center">
      <Button variant="ghost" size="block" className={cn('tw:min-w-0 tw:shrink tw:gap-2.5 tw:px-2 tw:py-1.5', isFocused && 'tw:bg-primary/10')} onClick={() => onFocus(event)}>
        <span className="tw:w-[58px] tw:shrink-0 tw:text-right tw:text-muted-foreground">{formatTime(event.time)}</span>
        <span className="tw:relative tw:flex tw:shrink-0 tw:self-stretch tw:items-center">
          <span className="tw:absolute tw:-inset-y-1.5 tw:left-1/2 tw:w-px tw:bg-input tw:group-first:top-1/2 tw:group-last:bottom-1/2" />
          <span className="tw:relative tw:flex tw:size-5 tw:items-center tw:justify-center tw:rounded-full tw:text-[11px] tw:font-bold tw:text-white" style={{ background: event.spotColor }}>{event.spotNumber}</span>
        </span>
        <span className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:sm:flex-row tw:sm:items-center tw:sm:justify-between tw:sm:gap-3">
          <PlaceName place={event.place} className="tw:sm:truncate" />
          <span className="tw:shrink-0 tw:text-[11px] tw:text-muted-foreground">{eventText(look, event.stayMs)}</span>
        </span>
      </Button>
      <Button asChild variant="link" size="sm" className="tw:shrink-0 tw:px-2 tw:text-[11px] tw:no-underline">
        <a href={mapsLink(event.place)} target="_blank" rel="noreferrer" title="Open in Google Maps" aria-label={`Open ${formatPosition(event.place)} in Google Maps`}><ExternalLink /> <span className="tw:hidden tw:sm:inline">Map</span></a>
      </Button>
    </li>
  );
}

function DutyBlock({ duty, isOpen, hasSignal, focusKey, onFocus }) {
  const openLook = hasSignal ? 'latest' : 'lastKnown';
  return (
    <div className="tw:overflow-hidden tw:rounded-lg tw:border tw:border-border">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-0.5 tw:bg-muted tw:px-3 tw:py-1.5 tw:text-entry">
        <b className="tw:text-[13px]">Duty {duty.number}</b>
        <span className="tw:text-muted-foreground">{formatPeriod(duty)}</span>
        {isOpen && <Badge variant={hasSignal ? 'success' : 'warning'}>{hasSignal ? 'On duty now' : 'On duty, no signal'}</Badge>}
        <span className="tw:ml-auto tw:font-semibold">{formatDuration(duty.to - duty.from)} · {duty.km.toFixed(1)} km</span>
      </div>
      <ol className="tw:m-0 tw:list-none tw:p-1">
        {duty.events.map((event) => (
          <EventRow key={event.key} event={event} look={event.kind === 'end' && isOpen ? openLook : event.kind} isFocused={focusKey === event.key} onFocus={onFocus} />
        ))}
      </ol>
    </div>
  );
}

function RouteSkeleton() {
  return (
    <div className="tw:flex tw:animate-pulse tw:flex-col tw:gap-2" aria-label="Loading the route">
      <div className="tw:h-5 tw:w-4/5 tw:rounded tw:bg-muted" />
      <div className="tw:h-[130px] tw:rounded-lg tw:bg-muted" />
    </div>
  );
}

function DayRoute({ route, status }) {
  return (
    <div className="tw:flex tw:flex-col tw:gap-2.5">
      <div className="tw:flex tw:flex-wrap tw:gap-x-5 tw:gap-y-1.5">
        <Fact label="On duty" icon={Timer} value={formatDuration(route.dutyMs)} />
        <Fact label="Travelled" icon={Route} value={`${route.km.toFixed(1)} km`} />
        <Fact label="Stops" icon={MapPin} value={route.halts} />
        <Fact label="Top speed" icon={Gauge} value={`${route.topSpeed} km/h`} />
      </div>
      {route.duties.toReversed().map((duty, index) => (
        <DutyBlock key={duty.number} duty={duty} isOpen={status !== OFFLINE && route.isToday && index === 0} hasSignal={status !== NO_SIGNAL} focusKey={route.focus?.key} onFocus={route.focusOn} />
      ))}
    </div>
  );
}

export default function RouteTimeline({ route, status }) {
  const hasRoute = route.places.length > 0;
  return (
    <section className="tw:rounded-xl tw:border tw:border-border tw:bg-background tw:p-3">
      <div className="tw:mb-3 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <div className="tw:mr-auto tw:flex tw:items-center tw:gap-1.5">
          <h4 className="tw:m-0 tw:flex tw:items-center tw:gap-1.5 tw:text-[14px] tw:font-bold"><Route className="tw:size-4 tw:text-primary" /> Route</h4>
          <InfoTip>The numbers are the same as on the map. Click a line to see the place there. A stop is 5 minutes or more at one place; a new duty begins when the phone sent no location for more than 5 minutes.</InfoTip>
        </div>
        <DateInput wrapperClassName="tw:w-[130px]" className="tw:h-8" value={route.day} maxDate={todayText()} onValueChange={route.setDay} />
        <Button size="lg" variant={route.isShown ? 'secondary' : 'default'} aria-pressed={route.isShown} disabled={!hasRoute} onClick={route.toggleShown}>
          <MapPinned /> {route.isShown ? 'Hide route' : 'Show route'}
        </Button>
        <Button size="lg" variant="secondary" disabled={route.places.length < 2} onClick={route.toggleReplay}>
          {route.isReplaying ? <><Square /> Stop</> : <><Play /> Replay</>}
        </Button>
      </div>
      {route.loading && <RouteSkeleton />}
      {!route.loading && !hasRoute && <p className="tw:m-0 tw:py-6 tw:text-center tw:text-[13px] tw:text-muted-foreground">No location was sent on this day.</p>}
      {!route.loading && hasRoute && <DayRoute route={route} status={status} />}
    </section>
  );
}
