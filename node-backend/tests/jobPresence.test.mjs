// "Somebody else has this job open": the server's list of open jobs (src/utils/customs/jobPresence.js) and the words
// of the Export screen's warning (frontend .../ExportEntryLayoutParts/jobPresence.js). No database, own clock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PRESENCE_TTL_MS,
  createJobPresence,
  jobIdOf,
  jobKindOf,
  screenIdOf,
} from '../src/utils/customs/jobPresence.js';
import {
  SCREEN_ID,
  clockOf,
  openElsewhereNames,
  openElsewhereText,
  openWarning,
  withOpenBy,
} from '../../frontend/src/components/ExportEntry/ExportEntryLayoutParts/jobPresence.js';

const START = Date.UTC(2027, 0, 2, 14, 20); // 19:50 in India
const clock = () => {
  let time = START;
  return { now: () => time, pass: (ms) => (time += ms) };
};
const docs = { kind: 'export', jobId: '1020', screenId: 'screen-docs-0001', userId: 7, user: 'DOCS' };
const admin = { kind: 'export', jobId: '1020', screenId: 'screen-admin-001', userId: 1, user: 'admin' };

test('the second screen is told who has the job open, the first one is told at its next turn', () => {
  const time = clock();
  const presence = createJobPresence({ now: time.now });
  assert.deepEqual(presence.open(docs), []);
  // DOCS keeps the job open for five minutes: its screen says so every half minute
  for (let turn = 0; turn < 10; turn += 1) {
    time.pass(30 * 1000);
    presence.open(docs);
  }
  const seenByAdmin = presence.open(admin);
  assert.deepEqual(seenByAdmin, [{ user: 'DOCS', since: new Date(START).toISOString(), sameUser: false }]);
  const seenByDocs = presence.open(docs);
  assert.equal(seenByDocs.length, 1);
  assert.equal(seenByDocs[0].user, 'admin');
});

test('a screen that stops saying so is forgotten after a minute and a half', () => {
  const time = clock();
  const presence = createJobPresence({ now: time.now });
  presence.open(docs);
  time.pass(PRESENCE_TTL_MS);
  assert.equal(presence.open(admin).length, 1); // still inside the time
  time.pass(1);
  assert.deepEqual(
    presence.open({ ...admin, screenId: 'screen-admin-002' }).map((other) => other.user),
    ['admin'],
  );
  time.pass(PRESENCE_TTL_MS + 1);
  assert.deepEqual(presence.openJobs('export'), {});
  assert.equal(presence.size(), 0); // nothing is kept for a job nobody has open
});

test('closing the job takes the screen off the list at once', () => {
  const presence = createJobPresence({ now: clock().now });
  presence.open(docs);
  presence.open(admin);
  presence.close(docs);
  assert.deepEqual(presence.open(admin), []);
  presence.close(admin);
  presence.close(admin); // twice does no harm
  assert.equal(presence.size(), 0);
});

test('the same user on two screens is told as "you, in another window"', () => {
  const presence = createJobPresence({ now: clock().now });
  presence.open(docs);
  const second = presence.open({ ...docs, screenId: 'screen-docs-0002' });
  assert.deepEqual(
    second.map((other) => other.sameUser),
    [true],
  );
});

test('the job list gets every job that is open somewhere else, by kind', () => {
  const presence = createJobPresence({ now: clock().now });
  presence.open(docs);
  presence.open({ ...admin, jobId: '1021' });
  presence.open({ ...admin, kind: 'import', jobId: '55', screenId: 'screen-admin-imp' });
  const forDocs = presence.openJobs('export', { screenId: docs.screenId, userId: docs.userId });
  assert.deepEqual(Object.keys(forDocs), ['1021']); // its own job is not "elsewhere"
  assert.equal(forDocs['1021'][0].user, 'admin');
  assert.deepEqual(Object.keys(presence.openJobs('export')).sort(), ['1020', '1021']);
  assert.deepEqual(Object.keys(presence.openJobs('import')), ['55']);
});

test('only a job kind, a job id and a screen id that look like one are taken', () => {
  assert.equal(jobKindOf('Export'), 'export');
  assert.equal(jobKindOf('IMPORT'), 'import');
  assert.equal(jobKindOf('accounts'), '');
  assert.equal(jobIdOf('1020'), '1020');
  assert.equal(jobIdOf(1020), '1020');
  assert.equal(jobIdOf('0'), '');
  assert.equal(jobIdOf('10 OR 1'), '');
  assert.equal(jobIdOf(undefined), '');
  assert.equal(screenIdOf('abcDEF_123-xyz'), 'abcDEF_123-xyz');
  assert.equal(screenIdOf('short'), '');
  assert.equal(screenIdOf('has space in it 123'), '');
  assert.equal(screenIdOf(SCREEN_ID), SCREEN_ID); // what the Export screen sends is taken
  assert.equal(SCREEN_ID.length, 20);
});

// ---- the words on the screen ----
const at = (hours, minutes) => new Date(2027, 0, 2, hours, minutes).toISOString();

test('who has it open and since when', () => {
  assert.equal(clockOf(at(19, 50)), '7:50 pm');
  assert.equal(clockOf(at(0, 5)), '12:05 am');
  assert.equal(clockOf(at(12, 0)), '12:00 pm');
  assert.equal(clockOf('never'), '');
  const others = [
    { user: 'DOCS', since: at(19, 50), sameUser: false },
    { user: 'admin', since: at(20, 2), sameUser: true },
  ];
  assert.equal(openElsewhereText(others), 'DOCS (since 7:50 pm), you, in another window (since 8:02 pm)');
  assert.equal(openElsewhereNames(others), 'DOCS, YOU (OTHER WINDOW)');
  assert.equal(openElsewhereNames([others[0], { ...others[0], since: at(20, 0) }]), 'DOCS'); // DOCS on two screens
  assert.equal(openElsewhereText([]), '');
  assert.equal(openElsewhereText(undefined), '');
});

test('the question before a job that is open elsewhere opens here', () => {
  const warning = openWarning('EXP/DEL/26/1014', [{ user: 'DOCS', since: at(19, 50), sameUser: false }]);
  assert.equal(warning.title, 'This job is open on another screen');
  assert.equal(warning.message, 'Job EXP/DEL/26/1014 is open now: DOCS (since 7:50 pm).');
  assert.match(warning.note, /^Open anyway: both screens can change the job/);
  assert.match(warning.note, /\nDo not open: the job stays closed here/);
  assert.equal(warning.okLabel, 'Open anyway');
  assert.equal(warning.cancelLabel, 'Do not open'); // the safe button, which has the focus
  assert.match(openWarning('', [{ user: 'DOCS', since: at(19, 50) }]).message, /^This job is open now: DOCS/);
});

test('the job list rows get who has the job open', () => {
  const rows = withOpenBy(
    [
      { id: 1020, jobNo: 'A' },
      { id: 1021, jobNo: 'B' },
    ],
    {
      1020: [{ user: 'DOCS', since: at(19, 50), sameUser: false }],
    },
  );
  assert.equal(rows[0].openBy, 'DOCS');
  assert.equal(rows[0].openByText, 'DOCS (since 7:50 pm)');
  assert.equal(rows[1].openBy, undefined);
  assert.deepEqual(withOpenBy([{ id: 1 }], null), [{ id: 1 }]);
  assert.deepEqual(withOpenBy(undefined, {}), []);
});
