import { getBatteryLevelAsync } from 'expo-battery';
import type { LocationObject } from 'expo-location';
import { startOfToday } from '@/lib/times';
import { useAuthStore } from '@/store/authStore';
import { useDutyStore } from '@/store/dutyStore';
import type { NamedPing, Ping, Position } from '@/types/field';
import { errorMessage, isUnreachable } from './axiosInstance';
import { fieldApi } from './fieldApi';
import { pingStore } from './pingStore';
import { placeName } from './placeNames';

// the server takes at most 200 in one call
const BATCH_SIZE = 100;
const MS_TO_KMH = 3.6;

// timers can sleep with the screen off, so a sending that never came back must not block the next ones for good
const GIVE_UP_AFTER_MS = 3 * 60 * 1000;

let sendingSince = 0;

/** the phone gives -1 for a value it does not know */
const known = (value: number | null) => (value !== null && value >= 0 ? value : null);

async function batteryPercent() {
  try {
    const level = known(await getBatteryLevelAsync());
    return level === null ? null : Math.round(level * 100);
  } catch {
    return null;
  }
}

const toPosition = ({ coords, timestamp }: LocationObject, battery: number | null): Position => ({
  lat: coords.latitude,
  lng: coords.longitude,
  accuracy: known(coords.accuracy),
  speed: (known(coords.speed) ?? 0) * MS_TO_KMH,
  heading: known(coords.heading),
  battery,
  recordedAt: new Date(timestamp).toISOString(),
});

export async function refreshTotals() {
  const { agent } = useAuthStore.getState();
  if (agent) useDutyStore.setState({ totals: await pingStore.totals(agent.id, startOfToday()) });
}

/** One after the other, so that the next position at the same place finds its name already known. */
async function withNames(pings: Ping[]) {
  const named: NamedPing[] = [];
  for (const ping of pings) named.push({ ...ping, locationName: await placeName(ping) });
  return named;
}

/** Sends all that waits on the phone, the oldest first, and answers how many went. What fails waits for the next try. */
export async function sendWaiting(): Promise<number> {
  const { agent } = useAuthStore.getState();
  if (!agent || Date.now() - sendingSince < GIVE_UP_AFTER_MS) return 0;
  const startedAt = Date.now();
  sendingSince = startedAt;
  let sent = 0;
  try {
    let batch = await pingStore.waiting(agent.id, BATCH_SIZE);
    while (batch.length > 0) {
      const accepted = await fieldApi.sendPings(agent.id, await withNames(batch));
      // the server answers "success" even when its database took none of them
      if (accepted === 0) throw new Error('The office server could not save the location. It is tried again.');
      await pingStore.markSent(agent.id, batch[batch.length - 1].id);
      sent += batch.length;
      batch = await pingStore.waiting(agent.id, BATCH_SIZE);
    }
    if (sent > 0) useDutyStore.setState({ lastSentAt: new Date().toISOString() });
    const { isOnDuty, mustTellEnd } = useDutyStore.getState();
    // every position makes the server show the field boy on the way, also one that comes in after his duty
    if (!isOnDuty && (sent > 0 || mustTellEnd)) {
      useDutyStore.setState({ mustTellEnd: true });
      await fieldApi.setOffline(agent.id);
      useDutyStore.setState({ mustTellEnd: false });
    }
    useDutyStore.setState({ sendProblem: '', hasNoInternet: false });
  } catch (error) {
    const hasNoInternet = isUnreachable(error);
    useDutyStore.setState({ hasNoInternet, sendProblem: hasNoInternet ? '' : errorMessage(error) });
  } finally {
    if (sendingSince === startedAt) sendingSince = 0;
  }
  await refreshTotals();
  return sent;
}

/** Keeps the positions the phone has just given and sends them. */
export async function recordLocations(locations: LocationObject[]) {
  const { agent } = useAuthStore.getState();
  if (!agent || locations.length === 0) return;
  const battery = await batteryPercent();
  const positions = locations.map((location) => toPosition(location, battery));
  for (const position of positions) await pingStore.add(agent.id, position);
  useDutyStore.setState({ lastPosition: positions[positions.length - 1] });
  await sendWaiting();
}
