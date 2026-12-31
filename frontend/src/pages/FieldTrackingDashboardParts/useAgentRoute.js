import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { fieldTrackingApi } from './fieldTrackingApi';
import { buildRoute, DUTY_GAP_MS } from './route';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const REPLAY_FRAMES = 150;
const REPLAY_FRAME_MS = 100;
const NO_PINGS = [];
// a phone that was without internet sends what it kept in several parts
const LATE_PINGS_WAIT_MS = 10000;

const twoDigits = (number) => String(number).padStart(2, '0');

/** Today as YYYY-MM-DD, by the clock of this PC. */
export const todayText = () => {
  const now = new Date();
  return `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`;
};

const timeOf = (ping) => new Date(ping.recordedAt).getTime();

async function loadPings(agentId, day) {
  const start = new Date(`${day}T00:00:00`).getTime();
  const end = start + DAY_MS;
  let pings;
  if (day === todayText()) {
    const answer = await fieldTrackingApi.history(agentId, Math.max(1, Math.ceil((Date.now() - start) / HOUR_MS)));
    pings = answer.data || [];
  } else {
    // the day report counts UTC days, so one day here lies in two of them
    const utcDays = [...new Set([start, end - 1].map((time) => new Date(time).toISOString().slice(0, 10)))];
    const answers = await Promise.all(utcDays.map((utcDay) => fieldTrackingApi.dayReport(agentId, utcDay)));
    pings = answers.flatMap((answer) => answer.data?.locations || []);
  }
  return pings.filter((ping) => timeOf(ping) >= start && timeOf(ping) < end);
}

/** The route of one agent on one day; his live pings are added to it as they come in. */
export default function useAgentRoute(agent) {
  const agentId = agent?.id;
  const [day, setDay] = useState(todayText);
  const [loaded, setLoaded] = useState(null);
  const [isShown, setIsShown] = useState(false);
  const [focus, setFocus] = useState(null);
  const [replayFrame, setReplayFrame] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);
  const viewKey = agentId ? `${agentId}|${day}` : null;

  useEffect(() => {
    if (!agentId) return undefined;
    let isCurrent = true;
    const load = async () => {
      let pings = NO_PINGS;
      try {
        pings = await loadPings(agentId, day);
      } catch (error) {
        if (isCurrent) toast.error('Could not load the route: ' + error.message);
      }
      if (!isCurrent) return;
      setFocus(null);
      setReplayFrame(null);
      setLoaded({ viewKey: `${agentId}|${day}`, pings });
    };
    load();
    return () => { isCurrent = false; };
  }, [agentId, day, reloadCount]);

  // a reload keeps the shown route until the new one is here
  const isLoaded = Boolean(viewKey) && loaded?.viewKey === viewKey;
  const pings = isLoaded ? loaded.pings : NO_PINGS;
  const isToday = day === todayText();
  const livePings = (isToday && agent?.livePings) || NO_PINGS;
  const route = useMemo(() => {
    const lastLoaded = pings.length ? timeOf(pings[pings.length - 1]) : 0;
    return buildRoute(isLoaded ? [...pings, ...livePings.filter((ping) => timeOf(ping) > lastLoaded)] : NO_PINGS);
  }, [isLoaded, pings, livePings]);

  // the live line brings only the newest position; those kept on the phone meanwhile are read from the server
  const newest = livePings[livePings.length - 1];
  const previous = livePings[livePings.length - 2] ?? pings[pings.length - 1];
  const lateSince = isLoaded && newest && previous && timeOf(newest) - timeOf(previous) > DUTY_GAP_MS ? newest.recordedAt : null;
  const [reloadFor, setReloadFor] = useState(null);
  if (lateSince && lateSince !== reloadFor) setReloadFor(lateSince);
  useEffect(() => {
    if (!reloadFor) return undefined;
    const timer = setTimeout(() => setReloadCount((count) => count + 1), LATE_PINGS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [reloadFor]);

  const isReplaying = isLoaded && replayFrame !== null;
  useEffect(() => {
    if (!isReplaying) return undefined;
    const timer = setInterval(() => setReplayFrame((frame) => (frame === null || frame >= REPLAY_FRAMES ? null : frame + 1)), REPLAY_FRAME_MS);
    return () => clearInterval(timer);
  }, [isReplaying]);

  const replayPlace = isReplaying ? route.places[Math.round((replayFrame / REPLAY_FRAMES) * (route.places.length - 1))] : null;

  return {
    ...route,
    day,
    setDay: (newDay) => newDay && setDay(newDay),
    isToday,
    loading: Boolean(agentId) && !isLoaded,
    viewKey: isLoaded ? viewKey : null,
    isShown,
    toggleShown: () => {
      setIsShown(!isShown);
      setFocus(null);
      setReplayFrame(null);
    },
    focus,
    /** shows an event of the day on the map */
    focusOn: (event) => {
      setIsShown(true);
      setFocus({ key: event.key, spotNumber: event.spotNumber, lat: event.place.lat, lng: event.place.lng });
    },
    isReplaying,
    replayPlace,
    toggleReplay: () => {
      setIsShown(true);
      setFocus(null);
      setReplayFrame(isReplaying ? null : 0);
    },
    reload: useCallback(() => setReloadCount((count) => count + 1), []),
  };
}
