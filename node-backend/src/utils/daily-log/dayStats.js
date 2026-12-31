// The figures of one day, kept in memory while the server runs. dailyLog.js writes them to the logs folder.
export const SLOW_MS = 1000;

const SLOWEST_KEPT = 15;
const ERROR_TEXT_MAX = 200;
const HOURS = 24;
const twoDigits = (number) => String(number).padStart(2, '0');

/** "2026-12-31", the day on the server's own clock. */
export const dayOf = (date) =>
  [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())].join('-');
/** "14:05" */
export const clockOf = (date) => `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;

export const emptyDay = (day) => ({
  day,
  requests: 0,
  totalMs: 0,
  slow: 0,
  cancelled: 0,
  hours: Array(HOURS).fill(0),
  userIds: [],
  routes: {}, // route -> { calls, totalMs, maxMs, slow }
  slowest: [], // the slowest single calls: { time, route, milliseconds, status }
  failures: {}, // "500 GET /api/x" -> { status, route, count, lastTime, text }
  starts: [], // { time, took }
  peakMemoryMb: 0,
});

let stats = emptyDay(dayOf(new Date()));
let onDayEnd = () => {};

/** The figures of today. The first call of a new day hands the finished day over and begins a new one. */
export function todayStats(now = new Date()) {
  const day = dayOf(now);
  if (stats.day !== day) {
    const finished = stats;
    stats = emptyDay(day);
    onDayEnd(finished);
  }
  return stats;
}

/** Goes on with the figures of earlier today, after a restart. */
export function continueDay(saved) {
  stats = { ...emptyDay(saved.day), ...saved };
}

export function whenDayEnds(callback) {
  onDayEnd = callback;
}

function noteFailure(today, { route, status, errorText }, now) {
  const key = `${status} ${route}`;
  const failure = (today.failures[key] ??= { status, route, count: 0, lastTime: '', text: '' });
  failure.count += 1;
  failure.lastTime = clockOf(now);
  if (errorText) failure.text = String(errorText).replace(/\s+/g, ' ').slice(0, ERROR_TEXT_MAX);
}

function noteSlowest(today, call) {
  const fastestKept = today.slowest[SLOWEST_KEPT - 1];
  if (fastestKept && fastestKept.milliseconds >= call.milliseconds) return;
  today.slowest.push(call);
  today.slowest.sort((first, second) => second.milliseconds - first.milliseconds);
  today.slowest.length = Math.min(today.slowest.length, SLOWEST_KEPT);
}

export function noteRequest(request, now = new Date()) {
  const { route, milliseconds, status, isCancelled, userId } = request;
  const today = todayStats(now);
  const isSlow = milliseconds >= SLOW_MS;
  today.requests += 1;
  today.totalMs += milliseconds;
  today.hours[now.getHours()] += 1;
  if (userId && !today.userIds.includes(userId)) today.userIds.push(userId);

  const figures = (today.routes[route] ??= { calls: 0, totalMs: 0, maxMs: 0, slow: 0 });
  figures.calls += 1;
  figures.totalMs += milliseconds;
  figures.maxMs = Math.max(figures.maxMs, milliseconds);
  if (isSlow) {
    today.slow += 1;
    figures.slow += 1;
    noteSlowest(today, { time: clockOf(now), route, milliseconds, status: isCancelled ? 'left' : status });
  }
  if (isCancelled) today.cancelled += 1;
  else if (status >= 400) noteFailure(today, request, now);
}

export function noteServerStart(took, now = new Date()) {
  todayStats(now).starts.push({ time: clockOf(now), took });
}

export function noteMemory(usedMb) {
  const today = todayStats();
  today.peakMemoryMb = Math.max(today.peakMemoryMb, usedMb);
}
