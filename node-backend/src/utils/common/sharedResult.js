// One answer shared for a short time by every caller of the same heavy read (a dashboard).
// - Calls that come while the read is still running wait for that same read instead of starting their own: a page
//   refreshed ten times (or ten users opening the dashboard together) runs the query once, not ten times.
// - The answer is kept for `ttlMs`; forgetResults(prefix) drops it at once after a save, so a change shows next time.
// A read that fails is not kept: the next call tries again.

const entries = new Map(); // key -> { at, value, hasValue, pending, generation }
let generation = 0;

/** The kept answer of `key` when it is younger than ttlMs, else the result of compute() (shared while it runs). */
export function sharedResult(key, ttlMs, compute) {
  const entry = entries.get(key);
  if (entry && entry.pending) return entry.pending;
  if (entry && entry.hasValue && Date.now() - entry.at < ttlMs) return Promise.resolve(entry.value);

  const startedIn = generation;
  const pending = Promise.resolve()
    .then(compute)
    .then((value) => {
      // a save while the read ran: answer this caller, but do not keep a value that may already be old
      if (startedIn === generation) entries.set(key, { at: Date.now(), value, hasValue: true });
      else entries.delete(key);
      return value;
    })
    .catch((error) => {
      entries.delete(key);
      throw error;
    });
  entries.set(key, { ...(entry || {}), pending });
  return pending;
}

/** Drops the kept answers whose key starts with `prefix` (all when no prefix). */
export function forgetResults(prefix = '') {
  generation += 1;
  for (const key of [...entries.keys()]) if (key.startsWith(prefix)) entries.delete(key);
}
