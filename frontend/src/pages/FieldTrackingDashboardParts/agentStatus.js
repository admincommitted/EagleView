export function formatLastSeen(lastSeen) {
  if (!lastSeen) return '—';
  const minutes = Math.floor((Date.now() - new Date(lastSeen).getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} mins ago`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} hours ago`;
  return `${Math.floor(minutes / 1440)} days ago`;
}

const isMoving = (status) => status === 'In Transit' || status === 'Active';

// colour of the map marker (drawn as Leaflet HTML, so a real colour value)
export const statusMarkerColor = (status) => (isMoving(status) ? '#10b981' : status === 'Idle' ? '#f59e0b' : '#94a3b8');

export const statusBadgeVariant = (status) => (isMoving(status) ? 'success' : status === 'Idle' ? 'warning' : 'neutral');

export const batteryTextClass = (level) => (level > 50 ? 'tw:text-success' : level > 20 ? 'tw:text-warning' : 'tw:text-destructive');

const NO_TASK = 'None';
export const hasTask = (agent) => Boolean(agent.task) && agent.task !== NO_TASK;
export const hasOpenTask = (agent) => hasTask(agent) && agent.taskStatus !== 'Done';

export const fromServerAgent = (agent) => ({
  ...agent,
  lat: agent.currentLat,
  lng: agent.currentLng,
  // the server keeps the place of the task here, not where the agent is
  taskPlace: agent.currentLocation === 'Location Unknown' ? '' : agent.currentLocation,
  battery: agent.battery ?? 100,
  speed: agent.speed ?? '0 km/h',
  task: agent.currentTask ?? NO_TASK,
  lastSeenAt: agent.lastSeen,
  livePings: [],
});
