// Who has a job open on a screen right now.
//
// Two people could open the same job and type into it without knowing of each other: the second one to save was
// refused ("saved by ... after this screen opened it") and had to make the changes again. So a screen tells the
// server which job it has open, says so again every half minute while it stays open, and is told who else has it.
//
// A note that is not renewed for a minute and a half is dropped: a closed browser or a lost network leaves nothing
// behind, and there is never anything to unlock by hand. This is a warning, not a lock - the save still refuses a
// screen that does not show the job as it was last saved.
//
// Kept in the memory of the server process (EagleView runs as one PM2 process). A restart forgets who has what open,
// and every open screen says it again within half a minute.

export const PRESENCE_TTL_MS = 90 * 1000;
export const JOB_KINDS = ['export', 'import'];
const MAX_SCREENS_OF_JOB = 50;
const SCREEN_ID = /^[A-Za-z0-9_-]{8,64}$/;

const text = (value) => String(value === null || value === undefined ? '' : value).trim();

/** 'export' / 'import' in any case; '' for anything else. */
export const jobKindOf = (value) => {
  const kind = text(value).toLowerCase();
  return JOB_KINDS.includes(kind) ? kind : '';
};
/** The id of a saved job as text ('1020'); '' when it is not a whole number above 0. */
export const jobIdOf = (value) => (/^[1-9]\d{0,14}$/.test(text(value)) ? text(value) : '');
/** The id a browser tab gives itself; '' when it does not look like one. */
export const screenIdOf = (value) => (SCREEN_ID.test(text(value)) ? text(value) : '');

/**
 * The list of open jobs. `now` gives the time in ms (a test hands in its own clock).
 *
 *   open({ kind, jobId, screenId, userId, user })   this screen has the job open (said again = renewed);
 *                                                   answers who else has it: [{ user, since, sameUser }]
 *   close({ kind, jobId, screenId })                this screen let the job go
 *   openJobs(kind, { screenId, userId })            every open job of that kind: { jobId: [{ user, since, sameUser }] },
 *                                                   without the asking screen itself
 */
export function createJobPresence({ now = () => Date.now(), ttlMs = PRESENCE_TTL_MS } = {}) {
  const screensOfJob = new Map(); // "export/1020" -> Map(screenId -> { userId, user, since, seen })

  const keyOf = (kind, jobId) => `${kind}/${jobId}`;
  const isAlive = (screen) => now() - screen.seen <= ttlMs;
  const dropStale = (key) => {
    const screens = screensOfJob.get(key);
    if (!screens) return null;
    for (const [screenId, screen] of screens) if (!isAlive(screen)) screens.delete(screenId);
    if (!screens.size) screensOfJob.delete(key);
    return screens.size ? screens : null;
  };
  const shown = (screens, asking) =>
    [...screens]
      .filter(([screenId]) => screenId !== asking.screenId)
      .map(([, screen]) => ({
        user: screen.user,
        since: new Date(screen.since).toISOString(),
        sameUser: Boolean(asking.userId) && String(screen.userId) === String(asking.userId),
      }))
      .sort((one, other) => one.since.localeCompare(other.since));

  function open({ kind, jobId, screenId, userId, user }) {
    const key = keyOf(kind, jobId);
    const screens = dropStale(key) || new Map();
    const known = screens.get(screenId);
    if (known) known.seen = now();
    else if (screens.size < MAX_SCREENS_OF_JOB) {
      screens.set(screenId, { userId, user: text(user) || 'Another user', since: now(), seen: now() });
    }
    screensOfJob.set(key, screens);
    return shown(screens, { screenId, userId });
  }

  function close({ kind, jobId, screenId }) {
    const key = keyOf(kind, jobId);
    const screens = screensOfJob.get(key);
    if (!screens) return;
    screens.delete(screenId);
    if (!screens.size) screensOfJob.delete(key);
  }

  function openJobs(kind, asking = {}) {
    const jobs = {};
    for (const key of [...screensOfJob.keys()]) {
      if (!key.startsWith(`${kind}/`)) continue;
      const screens = dropStale(key);
      if (!screens) continue;
      const others = shown(screens, asking);
      if (others.length) jobs[key.slice(kind.length + 1)] = others;
    }
    return jobs;
  }

  return { open, close, openJobs, size: () => screensOfJob.size };
}
