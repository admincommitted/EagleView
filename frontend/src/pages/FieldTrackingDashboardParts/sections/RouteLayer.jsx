import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { CircleMarker, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { formatPeriod, formatTime } from '../route';

const ROUTE_COLOR = '#2563eb';
const SPOT_ZOOM = 17;
const MAX_VISITS_SHOWN = 3;
// the card of the agent stands above his place
const ROUTE_PADDING = { paddingTopLeft: [120, 170], paddingBottomRight: [120, 50] };

// Leaflet draws a marker from an HTML string, so its look is written as inline CSS here
const spotIcon = (number, color, isFocused) =>
  new L.divIcon({
    className: 'custom-leaflet-icon',
    html: `<div style="width:26px; height:26px; display:flex; align-items:center; justify-content:center; border-radius:50%; background:${color}; color:#fff; font-size:12px; font-weight:800; border:2px solid #fff; box-shadow:0 0 0 ${isFocused ? '4px rgba(37,99,235,.55)' : '1px rgba(15,23,42,.35)'};">${number}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

/** Shows the whole route when it is opened or replayed, and moves to a spot picked in the list. */
function RouteView({ route }) {
  const map = useMap();
  const { viewKey, places, focus, isReplaying } = route;

  useEffect(() => {
    if (!viewKey || !places.length) return;
    map.fitBounds(places.map((place) => [place.lat, place.lng]), { ...ROUTE_PADDING, maxZoom: 17 });
    // only for another route or a replay: a live ping must not take the map away from where the user moved it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, viewKey, isReplaying]);

  useEffect(() => {
    if (focus) map.flyTo([focus.lat, focus.lng], SPOT_ZOOM, { duration: 0.8 });
  }, [map, focus]);
  return null;
}

function SpotMarker({ spot, isFocused }) {
  const icon = useMemo(() => spotIcon(spot.number, spot.color, isFocused), [spot.number, spot.color, isFocused]);
  const hiddenVisits = spot.visits.length - MAX_VISITS_SHOWN;
  return (
    <Marker position={[spot.lat, spot.lng]} icon={icon}>
      <Tooltip permanent direction="bottom" offset={[0, 12]}>
        {spot.visits.slice(0, MAX_VISITS_SHOWN).map((visit) => <div key={visit.from} className="tw:text-[11px] tw:font-bold">{formatPeriod(visit)}</div>)}
        {hiddenVisits > 0 && <div className="tw:text-[11px]">+{hiddenVisits} more</div>}
      </Tooltip>
    </Marker>
  );
}

export default function RouteLayer({ route }) {
  const { spots, places } = route;
  if (!places.length) return null;
  return (
    <>
      <RouteView route={route} />
      <Polyline positions={route.gaps} color="#64748b" weight={3} opacity={0.8} dashArray="4 8" />
      <Polyline positions={route.lines} color="#ffffff" weight={8} opacity={0.9} />
      <Polyline positions={route.lines} color={ROUTE_COLOR} weight={5} />
      {route.dots.map((dot) => (
        <CircleMarker key={dot.from} center={[dot.lat, dot.lng]} radius={4} color={ROUTE_COLOR} weight={2} fillColor="#ffffff" fillOpacity={1}>
          <Tooltip>{formatTime(dot.from)}</Tooltip>
        </CircleMarker>
      ))}
      {spots.map((spot) => <SpotMarker key={spot.number} spot={spot} isFocused={route.focus?.spotNumber === spot.number} />)}
      {route.replayPlace && (
        <CircleMarker center={[route.replayPlace.lat, route.replayPlace.lng]} radius={11} color="#ffffff" weight={3} fillColor="#7c3aed" fillOpacity={1}>
          <Tooltip permanent direction="top" offset={[0, -10]}>{formatTime(route.replayPlace.from)}</Tooltip>
        </CircleMarker>
      )}
    </>
  );
}
