// A browser tab that was open before an update of EagleView asks for screen files the server no longer has. The page
// then loads itself again once to get the new version, instead of showing "Something went wrong on this screen".
// Run: node --test tests/newVersionReload.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { isMissingScreenFile, mayReloadNow, reloadForNewVersion } from '../../frontend/src/utils/newVersionReload.js';

const memory = () => {
  const kept = {};
  return { getItem: (key) => (key in kept ? kept[key] : null), setItem: (key, value) => (kept[key] = String(value)) };
};

test('a missing screen file is told apart from a real fault of the screen', () => {
  const live =
    'Failed to fetch dynamically imported module: http://125.63.69.36:5001/assets/DirectorDashboard-BB47TzU-.js';
  assert.equal(isMissingScreenFile(new TypeError(live)), true);
  assert.equal(
    isMissingScreenFile(new TypeError('error loading dynamically imported module: http://x/assets/A.js')),
    true,
  );
  assert.equal(isMissingScreenFile(new TypeError('Importing a module script failed.')), true);
  assert.equal(isMissingScreenFile(new Error('Unable to preload CSS for /assets/index-abc.css')), true);
  assert.equal(isMissingScreenFile(new TypeError("Cannot read properties of undefined (reading 'map')")), false);
  assert.equal(isMissingScreenFile(new Error('Network Error')), false);
  assert.equal(isMissingScreenFile(null), false);
});

test('the page loads again once, not again within the next minute', () => {
  const storage = memory();
  let reloads = 0;
  const reload = () => (reloads += 1);
  const start = 1_800_000_000_000;
  assert.equal(reloadForNewVersion({ storage, reload, now: start }), true);
  assert.equal(reloads, 1);
  // the file is still missing right after the reload: the message stays, no second reload
  assert.equal(reloadForNewVersion({ storage, reload, now: start + 5_000 }), false);
  assert.equal(reloadForNewVersion({ storage, reload, now: start + 59_000 }), false);
  assert.equal(reloads, 1);
  // the next update, hours later, is answered again
  assert.equal(reloadForNewVersion({ storage, reload, now: start + 3 * 3600_000 }), true);
  assert.equal(reloads, 2);
});

test('a browser that keeps no notes is not sent into a round of reloads', () => {
  let reloads = 0;
  const refusing = {
    getItem: () => null,
    setItem: () => {
      throw new Error('storage is off');
    },
  };
  assert.equal(reloadForNewVersion({ storage: refusing, reload: () => (reloads += 1), now: 5 }), false);
  assert.equal(reloads, 0);
});

test('mayReloadNow', () => {
  assert.equal(mayReloadNow(null, 1000), true);
  assert.equal(mayReloadNow('', 1000), true);
  assert.equal(mayReloadNow('1000', 1000 + 60_000), false);
  assert.equal(mayReloadNow('1000', 1000 + 60_001), true);
});
