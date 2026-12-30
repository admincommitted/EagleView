import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { Maximize, Minimize } from 'lucide-react';
import { AttributionControl, LayersControl, MapContainer, Marker, TileLayer, useMap } from 'react-leaflet';
import { Button } from '@/components/ui';
import { statusMarkerColor } from '../agentStatus';
import useFullScreen from '../useFullScreen';
import RouteLayer from './RouteLayer';

const MOVING_CLASS = 'map-moving';
const MAP_CENTER = [28.60, 77.20];

// OpenStreetMap refuses map pictures ("403 Access blocked") when it cannot see which site is asking. Our server hides
// that from every other site (Referrer-Policy: same-origin), so the map pictures alone are allowed to say it.
// Only the site address goes out, never the page or anything on it.
const TILE_REFERRER_POLICY = 'strict-origin-when-cross-origin';

const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

// Only maps that work without a key are listed. CARTO's dark and light maps were taken out: they now ask for an API key.
const BASE_LAYERS = [
  { name: '🗺️ Street View', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: OSM_CREDIT, maxZoom: 19, checked: true },
  { name: '🛰️ Satellite View', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attribution: '&copy; Esri &mdash; Source: Esri, USDA, USGS', maxZoom: 19 },
  { name: '🏔️ Terrain View', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', attribution: `Map data: ${OSM_CREDIT} | Map style: &copy; OpenTopoMap (CC-BY-SA)`, maxZoom: 17 },
];

const ROLE_EMOJI = { 'fleet driver': '🚚', 'doc collection': '🛵', 'customs clerk': '📋', 'airport runner': '✈️' };

// The marker is an HTML string, so the agent's name (typed on a phone, not by the office) is written as plain text:
// a name carrying HTML / script must show as letters, never run in the office screen.
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

// Leaflet draws the marker from an HTML string, so its look is written as inline CSS here
function agentIcon({ name, role, status }, isSelected) {
  const color = statusMarkerColor(status);
  const vehicleEmoji = ROLE_EMOJI[role?.toLowerCase()] || '👤';
  return new L.divIcon({
    className: 'custom-leaflet-icon agent-marker',
    html: `<div style="display:flex; flex-direction:column; align-items:center; transform: translate(-50%, -100%); width: 150px;">
              <div style="background:${isSelected ? '#0f172a' : '#ffffff'}; color:${isSelected ? '#ffffff' : '#0f172a'}; padding:4px 8px; border-radius:12px; font-size:12px; font-weight:700; white-space:nowrap; border:${isSelected ? 'none' : '1px solid #cbd5e1'}; margin-bottom:4px; z-index:${isSelected ? '100' : '10'}; pointer-events: auto;">
                  ${escapeHtml(name)}
              </div>
              <div style="width:28px; height:28px; background:${color}; border-radius:50%; border:3px solid white; z-index:${isSelected ? '100' : '10'}; position:relative; display: flex; align-items: center; justify-content: center; font-size: 14px;">
                 ${vehicleEmoji}
                 ${isSelected ? '<div style="position:absolute; inset:-8px; background:rgba(14,165,233,0.4); border-radius:50%; animation:ping 1.5s infinite"></div>' : ''}
              </div>
           </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function AgentMarker({ agent, isSelected, onSelect }) {
  const { name, role, status } = agent;
  const icon = useMemo(() => agentIcon({ name, role, status }, isSelected), [name, role, status, isSelected]);
  return <Marker position={[agent.lat, agent.lng]} icon={icon} zIndexOffset={isSelected ? 1000 : 0} eventHandlers={{ click: () => onSelect(agent.id) }} />;
}

/** Shows the picked agent, else all of them. It does not follow each ping, so the user can move the map in peace. */
function MapFocus({ agents, selectedAgent }) {
  const map = useMap();
  const agentId = selectedAgent?.id;
  const placedAgents = agents.filter((agent) => agent.lat);
  const hasPlacedAgents = placedAgents.length > 0;
  useEffect(() => {
    if (selectedAgent?.lat) map.flyTo([selectedAgent.lat, selectedAgent.lng], 15, { duration: 1 });
    else if (!agentId && hasPlacedAgents) map.fitBounds(placedAgents.map((agent) => [agent.lat, agent.lng]), { padding: [60, 60], maxZoom: 14 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId, hasPlacedAgents, map]);
  return null;
}

/** Markers glide to a new position, but must stick to the map while it is being zoomed. */
function MovingFlag() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const start = () => container.classList.add(MOVING_CLASS);
    const stop = () => container.classList.remove(MOVING_CLASS);
    map.on('movestart zoomstart', start).on('moveend', stop);
    return () => map.off('movestart zoomstart', start).off('moveend', stop);
  }, [map]);
  return null;
}

/** Leaflet draws only the size it knows, so it is told when the map gets bigger or smaller. */
function MapSize() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export default function AgentMap({ agents, selectedAgent, route, onSelect }) {
  const { isFullScreen, toggleFullScreen } = useFullScreen();
  const fullScreenLabel = isFullScreen ? 'Close full screen' : 'Show the map in full screen';
  return (
    <div className={isFullScreen ? 'map-full-screen tw:fixed tw:inset-0 tw:z-[1]' : 'tw:relative tw:z-[1] tw:h-full'}>
      <Button className="tw:absolute tw:top-[84px] tw:left-[10px] tw:z-[2] tw:size-[34px] tw:p-0" title={fullScreenLabel} aria-label={fullScreenLabel} onClick={toggleFullScreen}>
        {isFullScreen ? <Minimize className="tw:size-4" /> : <Maximize className="tw:size-4" />}
      </Button>
      <MapContainer center={MAP_CENTER} zoom={11} zoomControl scrollWheelZoom attributionControl={false} className="tw:h-full tw:w-full">
        {/* The map owners ask for their name to stay on the map. Bottom left, because the chat robot sits over the right corner. */}
        <AttributionControl position="bottomleft" prefix={false} />
        <LayersControl position="topright">
          {BASE_LAYERS.map((layer) => (
            <LayersControl.BaseLayer key={layer.name} checked={layer.checked} name={layer.name}>
              <TileLayer url={layer.url} attribution={layer.attribution} maxZoom={layer.maxZoom} referrerPolicy={TILE_REFERRER_POLICY} />
            </LayersControl.BaseLayer>
          ))}
        </LayersControl>

        <MapSize />
        <MovingFlag />
        <MapFocus agents={agents} selectedAgent={selectedAgent} />

        {selectedAgent && route.isShown && <RouteLayer route={route} />}

        {agents.filter((agent) => agent.lat).map((agent) => (
          <AgentMarker key={agent.id} agent={agent} isSelected={selectedAgent?.id === agent.id} onSelect={onSelect} />
        ))}
      </MapContainer>
    </div>
  );
}
