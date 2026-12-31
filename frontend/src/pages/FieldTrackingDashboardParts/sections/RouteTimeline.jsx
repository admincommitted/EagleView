import { Fragment } from 'react';
import { Clock, ExternalLink, Gauge, LogIn, LogOut, MapPin, MapPinned, Play, Route, Square, Timer } from 'lucide-react';
import { Badge, Button, DateInput } from '@/components/ui';
import { cn } from '@/lib/utils';
import { formatDuration, formatPeriod, formatPosition, formatTime } from '../route';
import { todayText } from '../useAgentRoute';
import usePlaceName from '../usePlaceName';
import FactTile from './FactTile';

const EVENT_LOOKS = {
  start: { title: 'Duty started', icon: LogIn, className: 'tw:bg-success' },
  stop: { title: 'Stopped here', icon: MapPin, className: 'tw:bg-warning' },
  end: { title: 'Duty ended', icon: LogOut, className: 'tw:bg-destructive' },
  latest: { title: 'Latest location', icon: MapPin, className: 'tw:bg-primary' },
};

const mapsLink = ({ lat, lng }) => `https://www.google.com/maps?q=${lat},${lng}`;

function PlaceName({ place, spotNumber }) {
  const name = usePlaceName(place);
  if (name === undefined) return <span className="tw:inline-block tw:h-3 tw:w-32 tw:animate-pulse tw:self-center tw:rounded tw:bg-muted" aria-label="Looking for the name of the place" />;
  return <span className="tw:min-w-0 tw:sm:truncate" title={name}>{spotNumber}. {name || formatPosition(place)}</span>;
}

function EventRow({ event, look, isFocused, onFocus }) {
  const { title, icon: Icon, className } = EVENT_LOOKS[look];
  const position = formatPosition(event.place);
  return (
    <li className="tw:flex tw:items-center">
      <Button variant="ghost" size="block" className={cn('tw:min-w-0 tw:shrink tw:gap-2 tw:px-1.5 tw:py-1', isFocused && 'tw:bg-primary/10')} onClick={() => onFocus(event)}>
        <span className={cn('tw:flex tw:size-5 tw:shrink-0 tw:items-center tw:justify-center tw:rounded-full tw:text-white', className)}><Icon className="tw:size-3" /></span>
        <span className="tw:flex tw:min-w-0 tw:flex-wrap tw:items-baseline tw:sm:flex-nowrap tw:gap-x-2 tw:text-[11px] tw:text-muted-foreground">
          <b className="tw:shrink-0 tw:text-[12px] tw:text-foreground">{formatTime(event.time)} · {title}</b>
          <PlaceName place={event.place} spotNumber={event.spotNumber} />
          {event.stayMs > 0 && <b className="tw:shrink-0 tw:text-foreground">stayed {formatDuration(event.stayMs)}</b>}
        </span>
      </Button>
      <Button asChild variant="link" size="sm" className="tw:shrink-0 tw:px-1.5 tw:text-[11px]">
        <a href={mapsLink(event.place)} target="_blank" rel="noreferrer" aria-label={`Open ${position} in Google Maps`}><ExternalLink /> <span className="tw:hidden tw:sm:inline">Google </span>Map</a>
      </Button>
    </li>
  );
}

function DutyBlock({ duty, isOpen, focusKey, onFocus }) {
  return (
    <div className="tw:rounded-lg tw:border tw:border-border">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-1 tw:border-b tw:border-border tw:bg-page tw:px-2.5 tw:py-1 tw:text-entry">
        <b className="tw:text-[13px]">Duty {duty.number}</b>
        <span className="tw:text-muted-foreground">{formatPeriod(duty)}</span>
        {isOpen && <Badge variant="success">On duty now</Badge>}
        <span className="tw:ml-auto tw:font-bold">{formatDuration(duty.to - duty.from)} · {duty.km.toFixed(1)} km</span>
      </div>
      <ol className="tw:m-0 tw:list-none tw:p-0.5">
        {duty.events.map((event) => (
          <EventRow key={event.key} event={event} look={event.kind === 'end' && isOpen ? 'latest' : event.kind} isFocused={focusKey === event.key} onFocus={onFocus} />
        ))}
      </ol>
    </div>
  );
}

function RouteSkeleton() {
  return (
    <div className="tw:flex tw:animate-pulse tw:flex-col tw:gap-2" aria-label="Loading the route">
      <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:xl:grid-cols-4">{[0, 1, 2, 3].map((tile) => <div key={tile} className="tw:h-[54px] tw:rounded-xl tw:bg-muted" />)}</div>
      <div className="tw:h-[130px] tw:rounded-lg tw:bg-muted" />
    </div>
  );
}

function DayRoute({ route, isOnDuty }) {
  const newestFirst = route.duties.toReversed();
  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      <div className="tw:grid tw:grid-cols-2 tw:gap-2 tw:xl:grid-cols-4">
        <FactTile label="On duty" icon={Timer} value={formatDuration(route.dutyMs)} />
        <FactTile label="Travelled" icon={Route} value={`${route.km.toFixed(1)} km`} />
        <FactTile label="Stops" icon={MapPin} iconClass="tw:text-warning" value={route.halts} />
        <FactTile label="Top speed" icon={Gauge} value={`${route.topSpeed} km/h`} />
      </div>
      {newestFirst.map((duty, index) => (
        <Fragment key={duty.number}>
          {index > 0 && (
            <div className="tw:flex tw:items-center tw:justify-center tw:gap-1.5 tw:text-entry tw:text-muted-foreground">
              <Clock className="tw:size-3.5" /> Off duty for {formatDuration(newestFirst[index - 1].from - duty.to)}
            </div>
          )}
          <DutyBlock duty={duty} isOpen={isOnDuty && route.isToday && index === 0} focusKey={route.focus?.key} onFocus={route.focusOn} />
        </Fragment>
      ))}
      <p className="tw:m-0 tw:text-[11px] tw:text-muted-foreground">Off duty means the phone sent no location for more than 5 minutes. A stop is 5 minutes or more at one place. Click a line to see the place on the map.</p>
    </div>
  );
}

export default function RouteTimeline({ route, isOnDuty }) {
  const hasRoute = route.places.length > 0;
  return (
    <section className="tw:rounded-xl tw:border tw:border-border tw:bg-background tw:p-3">
      <div className="tw:mb-3 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <h4 className="tw:m-0 tw:mr-auto tw:flex tw:items-center tw:gap-1.5 tw:text-[14px] tw:font-bold"><Route className="tw:size-4 tw:text-primary" /> Route</h4>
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
      {!route.loading && hasRoute && <DayRoute route={route} isOnDuty={isOnDuty} />}
    </section>
  );
}
