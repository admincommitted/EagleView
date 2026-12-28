// After an update of EagleView the files of the screens have new names on the server. A browser tab that was open
// before the update still asks for the old name the first time a screen is opened; the server no longer has it, and
// the tab used to end in "Something went wrong on this screen". Such a failure means "a new version is there": the
// page is loaded again, which brings the new files. Once only - when the file is still missing a moment later (the
// network is down, the server really lost it), the message stays instead of the page loading again and again.
const RELOADED_AT_KEY = 'eagleview-reloaded-for-new-version';
const RETRY_AFTER_MS = 60 * 1000;

// the words Chrome / Edge, Firefox and Safari use when a screen's file cannot be fetched, and Vite's for its styles
const MISSING_SCREEN_FILE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

export const isMissingScreenFile = (error) => MISSING_SCREEN_FILE.test(String((error && error.message) || error || ''));

/** May the page load itself again now? Not when it already did so within the last minute. */
export const mayReloadNow = (lastReloadAt, now = Date.now()) => !Number(lastReloadAt) || now - Number(lastReloadAt) > RETRY_AFTER_MS;

/**
 * Loads the page again for the new version; true when it did. Without a place to note the time (a browser that keeps
 * nothing) it does not: the note is what stops an endless round of reloads.
 */
export function reloadForNewVersion({ storage, reload, now = Date.now() } = {}) {
  const notes = storage || window.sessionStorage;
  try {
    if (!mayReloadNow(notes.getItem(RELOADED_AT_KEY), now)) return false;
    notes.setItem(RELOADED_AT_KEY, String(now));
  } catch {
    return false;
  }
  (reload || (() => window.location.reload()))();
  return true;
}
