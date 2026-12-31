import 'leaflet/dist/leaflet.css';
import useFieldTracking from './FieldTrackingDashboardParts/useFieldTracking';
import useAgentRoute from './FieldTrackingDashboardParts/useAgentRoute';
import DashboardHeader from './FieldTrackingDashboardParts/sections/DashboardHeader';
import AgentList from './FieldTrackingDashboardParts/sections/AgentList';
import AgentDetails from './FieldTrackingDashboardParts/sections/AgentDetails';
import AgentMap from './FieldTrackingDashboardParts/sections/AgentMap';
import DashboardWindows from './FieldTrackingDashboardParts/sections/DashboardWindows';

// Leaflet markers are HTML strings, so the marker pulse and the map size are plain CSS, present while the screen is open
const MAP_CSS = `
  @keyframes ping {
    0% { transform: scale(0.5); opacity: 1; }
    100% { transform: scale(2.5); opacity: 0; }
  }
  .leaflet-container:not(.map-moving) .agent-marker { transition: transform 3s linear; }
  .leaflet-container { width: 100%; height: 100%; background: #e2e8f0; z-index: 1; }
  .leaflet-control-container .leaflet-top { z-index: 999; }
  .custom-leaflet-icon { background: transparent; border: none; }
  /* the page is a layer below the header and footer; windows (3000) and messages still show above the big map */
  .main-content:has(.map-full-screen) { position: relative; z-index: 2000; }
`;

// the cards and buttons of this screen have light grey outlines instead of the dark ones of the entry screens
const LIGHT_OUTLINES = { '--border': '#e2e8f0', '--input': '#d5dce6' };

export default function FieldTrackingDashboard() {
  const dashboard = useFieldTracking();
  const { selectedAgent, setSelectedAgentId, setOpenWindow } = dashboard;
  const route = useAgentRoute(selectedAgent);

  const refresh = () => {
    dashboard.fetchAgents();
    route.reload();
  };

  return (
    <div style={LIGHT_OUTLINES} className="tw:mx-auto tw:flex tw:flex-col tw:p-3 tw:lg:h-[calc(100vh-140px)] tw:lg:overflow-hidden">
      <style>{MAP_CSS}</style>
      <DashboardHeader onRefresh={refresh} onOpenWindow={setOpenWindow} />

      <div className="tw:grid tw:min-h-0 tw:flex-1 tw:grid-cols-1 tw:gap-3 tw:lg:grid-cols-2">
        <div className="tw:h-[45vh] tw:overflow-hidden tw:rounded-xl tw:border tw:border-border tw:lg:h-auto">
          <AgentMap agents={dashboard.agents} selectedAgent={selectedAgent} route={route} onSelect={setSelectedAgentId} />
        </div>
        <div className="tw:flex tw:min-h-0 tw:flex-col tw:overflow-hidden tw:rounded-xl tw:border tw:border-border tw:bg-card">
          {selectedAgent ? (
            <AgentDetails
              agent={selectedAgent}
              route={route}
              onBack={() => setSelectedAgentId(null)}
              onEdit={dashboard.startEditAgent}
              onDelete={dashboard.handleDeleteAgent}
              onAssignTask={() => setOpenWindow('task')}
              onMarkDone={dashboard.markTaskDone}
              onSiren={() => setOpenWindow('siren')}
            />
          ) : (
            <AgentList loading={dashboard.loading} agents={dashboard.agents} onSelect={setSelectedAgentId} onAddAgent={() => setOpenWindow('addAgent')} />
          )}
        </div>
      </div>

      <DashboardWindows dashboard={dashboard} />
    </div>
  );
}
