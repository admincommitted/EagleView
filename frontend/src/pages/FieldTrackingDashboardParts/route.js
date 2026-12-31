// Turns the raw location pings of a field boy into a route: the duties of the day, the halts with their time, and the lines.
const EARTH_RADIUS_METRES = 6371000;
const MAX_ACCURACY_METRES = 150;
const MAX_REAL_SPEED_KMH = 200;
const STOP_RADIUS_METRES = 100;
const STOP_MIN_MS = 5 * 60 * 1000;
export const DUTY_GAP_MS = 5 * 60 * 1000;
const MAX_WAY_DOTS = 40;
// the same colour for a place on the map and in the list
const SPOT_COLORS = { first: '#16a34a', last: '#dc2626', other: '#ea580c' };

const toRadians = (degrees) => (degrees * Math.PI) / 180;

function metresBetween(from, to) {
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(deltaLng / 2) ** 2;
  return EARTH_RADIUS_METRES * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isTooFast(from, to) {
  const hours = Math.max(to.time - from.time, 1000) / 3600000;
  return metresBetween(from, to) / 1000 / hours > MAX_REAL_SPEED_KMH;
}

function cleanPoints(pings) {
  const points = pings
    .filter((ping) => ping.lat && ping.lng && !(ping.accuracy > MAX_ACCURACY_METRES))
    .map((ping) => ({ lat: Number(ping.lat), lng: Number(ping.lng), name: ping.locationName, speed: Number(ping.speed) || 0, time: new Date(ping.recordedAt).getTime() }))
    .sort((first, second) => first.time - second.time);
  // a single ping far away from both of its neighbours is a GPS error
  return points.filter((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    return !(before && after && isTooFast(before, point) && isTooFast(point, after));
  });
}

/** The index of the last ping that is still at the place of the first one. */
function endOfStay(points, start) {
  let end = start;
  while (
    end + 1 < points.length
    && metresBetween(points[start], points[end + 1]) <= STOP_RADIUS_METRES
  ) end += 1;
  return end;
}

const average = (values) => values.reduce((total, value) => total + value, 0) / values.length;

/** Pings standing at one place for some minutes become one place, so GPS wobble draws no scribble. */
function toPlaces(points) {
  const places = [];
  let index = 0;
  while (index < points.length) {
    const end = endOfStay(points, index);
    const isStop = points[end].time - points[index].time >= STOP_MIN_MS;
    const stay = points.slice(index, isStop ? end + 1 : index + 1);
    places.push({
      lat: average(stay.map((point) => point.lat)),
      lng: average(stay.map((point) => point.lng)),
      name: stay.find((point) => point.name)?.name,
      from: stay[0].time,
      to: stay[stay.length - 1].time,
      isStop,
    });
    index += stay.length;
  }
  return places;
}

/** The server does not keep when a duty began or ended; the phone sends every 15 seconds, so a silence parts two duties. */
function splitIntoDuties(points) {
  const duties = [];
  points.forEach((point, index) => {
    if (index === 0 || point.time - points[index - 1].time > DUTY_GAP_MS) duties.push([]);
    duties[duties.length - 1].push(point);
  });
  return duties;
}

const isAt = (spot, place) => metresBetween(spot, place) <= STOP_RADIUS_METRES;

function toDuty(points, number) {
  const places = toPlaces(points);
  // GPS wobble around one place is no way travelled
  const hasMoved = places.some((place) => !isAt(places[0], place));
  const metres = places.slice(1).reduce((total, place, index) => total + metresBetween(places[index], place), 0);
  return {
    number,
    places,
    events: dutyEvents(number, places),
    from: points[0].time,
    to: points[points.length - 1].time,
    km: hasMoved ? metres / 1000 : 0,
    topSpeed: Math.max(...points.map((point) => (point.speed <= MAX_REAL_SPEED_KMH ? point.speed : 0))),
  };
}

/** What happened in a duty, in order: its start, each halt and its end. */
function dutyEvents(number, places) {
  const first = places[0];
  const last = places[places.length - 1];
  const eventAt = (kind, place, time) => ({ key: `${number}-${kind}-${time}`, kind, time, place, stayMs: place.isStop ? place.to - place.from : 0 });
  const events = [eventAt('start', first, first.from)];
  places.forEach((place) => {
    if (place.isStop && place !== first && place !== last) events.push(eventAt('stop', place, place.from));
  });
  // a duty spent at one place says once how long he stayed
  if (last.to > first.from) events.push({ ...eventAt('end', last, last.to), ...(last === first && { stayMs: 0 }) });
  return events;
}

/** The times a duty was at a spot: places in a row there are one visit; just driving past is none. */
function visitsOf(spot, { places, events }) {
  const visits = [];
  let visit = null;
  places.forEach((place) => {
    if (!isAt(spot, place)) { visit = null; return; }
    if (!visit) {
      visit = { from: place.from, hasEvent: false };
      visits.push(visit);
    }
    visit.to = place.to;
    if (events.some((event) => event.place === place)) visit.hasEvent = true;
  });
  return visits.filter(({ hasEvent }) => hasEvent);
}

/** Every place where something happened, numbered in order; coming back to one keeps its number. */
function toSpots(duties) {
  const spots = [];
  const events = duties.flatMap((duty) => duty.events);
  events.forEach((event) => {
    let spot = spots.find((known) => isAt(known, event.place));
    if (!spot) {
      spot = { number: spots.length + 1, lat: event.place.lat, lng: event.place.lng };
      spots.push(spot);
    }
    event.spotNumber = spot.number;
  });
  const lastNumber = events[events.length - 1]?.spotNumber;
  const colorOf = (number) => (number === 1 ? SPOT_COLORS.first : number === lastNumber ? SPOT_COLORS.last : SPOT_COLORS.other);
  events.forEach((event) => { event.spotColor = colorOf(event.spotNumber); });
  return spots.map((spot) => ({ ...spot, color: colorOf(spot.number), visits: duties.flatMap((duty) => visitsOf(spot, duty)) }));
}

/** { duties, spots, places, lines, gaps, dots, km, dutyMs, halts, topSpeed } of one day. */
export function buildRoute(pings) {
  const duties = splitIntoDuties(cleanPoints(pings)).map((points, index) => toDuty(points, index + 1));
  const spots = toSpots(duties);
  const places = duties.flatMap((duty) => duty.places);
  const positionOf = (place) => [place.lat, place.lng];
  const dotStep = Math.max(1, Math.ceil(places.length / MAX_WAY_DOTS));
  return {
    duties,
    spots,
    places,
    lines: duties.map((duty) => duty.places.map(positionOf)),
    gaps: duties.slice(1).map((duty, index) => [positionOf(duties[index].places[duties[index].places.length - 1]), positionOf(duty.places[0])]),
    dots: places.filter((place, index) => index % dotStep === 0 && !place.isStop),
    km: duties.reduce((total, duty) => total + duty.km, 0),
    dutyMs: duties.reduce((total, duty) => total + duty.to - duty.from, 0),
    halts: places.filter((place) => place.isStop).length,
    topSpeed: Math.round(Math.max(0, ...duties.map((duty) => duty.topSpeed))),
  };
}

export const formatTime = (time) => new Date(time).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** The time, with the date when it was not today. */
export function formatDayTime(value) {
  const date = new Date(value);
  if (date.toDateString() === new Date().toDateString()) return formatTime(date);
  return `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${formatTime(date)}`;
}

export const formatPeriod = ({ from, to }) => (formatTime(from) === formatTime(to) ? formatTime(from) : `${formatTime(from)} - ${formatTime(to)}`);

export const formatPosition = ({ lat, lng }) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

export function formatDuration(milliseconds) {
  const minutes = Math.round(milliseconds / 60000);
  if (minutes < 1) return 'under 1 min';
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 ? `${Math.floor(minutes / 60)} hr ${minutes % 60} min` : `${minutes / 60} hr`;
}
