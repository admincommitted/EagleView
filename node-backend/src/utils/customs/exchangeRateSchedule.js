// When the CBIC exchange rates are read from ICEGATE: at fixed times of the day (Indian time), kept in Settings >
// Exchange Rates. No database and no timers here, so the rules can be tested on plain values.

const IST_OFFSET_MS = 330 * 60000;
const DAY_MS = 24 * 60 * 60 * 1000;
const TIME_RX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const DEFAULT_TIMES = ['07:00', '19:00'];
export const MAX_TIMES = 4;
// a reading that failed is tried again after this, until it goes through
export const RETRY_MS = 30 * 60 * 1000;

/** The times as they are stored: valid, sorted, each once. */
export const cleanTimes = (list) =>
  [...new Set((Array.isArray(list) ? list : []).map((time) => String(time ?? '').trim()))]
    .filter((time) => TIME_RX.test(time))
    .sort();

/** The first problem in what was typed, or ''. */
export function timesProblem(list) {
  if (!Array.isArray(list) || !list.length) return 'Enter at least one time';
  const wrong = list.find((time) => !TIME_RX.test(String(time ?? '').trim()));
  if (wrong !== undefined) return `Not a time (HH:MM): ${String(wrong || 'blank').slice(0, 20)}`;
  if (cleanTimes(list).length > MAX_TIMES) return `At most ${MAX_TIMES} times a day`;
  return '';
}

// the moment of a time on the Indian day `dayShift` days from the one `now` falls in
function momentOf(time, now, dayShift) {
  const [hours, minutes] = time.split(':').map(Number);
  const indiaMidnight = Math.floor((now + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS;
  return indiaMidnight + dayShift * DAY_MS + (hours * 60 + minutes) * 60000;
}

/** The newest scheduled moment that has passed, in ms. */
export function lastSlot(times, now) {
  const passed = times.map((time) => momentOf(time, now, 0)).filter((moment) => moment <= now);
  return passed.length ? passed[passed.length - 1] : momentOf(times[times.length - 1], now, -1);
}

/** The next scheduled moment, in ms. */
export function nextSlot(times, now) {
  const coming = times.map((time) => momentOf(time, now, 0)).filter((moment) => moment > now);
  return coming.length ? coming[0] : momentOf(times[0], now, 1);
}

/**
 * True when the last scheduled reading has not been done: the time has come, the server was off at that time, or the
 * reading failed and the wait before the next try is over.
 */
export function isDue({ times, now, okAt, triedAt }) {
  const at = (value) => (value ? new Date(value).getTime() || 0 : 0);
  if (at(okAt) >= lastSlot(times, now)) return false;
  return at(triedAt) < lastSlot(times, now) || now - at(triedAt) >= RETRY_MS;
}
