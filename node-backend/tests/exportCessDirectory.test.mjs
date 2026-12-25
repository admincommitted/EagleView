// iCAFFE's export cess directory as EagleView keeps it (frontend/src/utils/exportCessDirectory.js): the lines must be
// the ones read from iCAFFE, to the last character.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cessDirectoryMatches, cessDirectoryRows } from '../../frontend/src/utils/exportCessDirectory.js';

test('the directory is the 1,659 lines of 555 RITCs read from iCAFFE', () => {
  const rows = cessDirectoryRows();
  assert.equal(rows.length, 1659);
  assert.equal(new Set(rows.map((row) => row.ritc)).size, 555);
  assert.equal(new Set(rows.map((row) => row.id)).size, 1659);
  assert.ok(
    rows.every(
      (row) =>
        /^\d{8}$/.test(row.ritc) && row.serialNo && row.serialNo.length <= 10 && Number.isFinite(Number(row.rate)),
    ),
  );
  // the same sum iCAFFE's page gave for its own list (FNV-1a over the sorted "ritc=serial@rate" lines)
  let sum = 2166136261;
  for (const line of rows.map((row) => `${row.ritc}=${row.serialNo}@${row.rate}`).sort()) {
    for (let index = 0; index < line.length; index += 1) sum = Math.imul(sum ^ line.charCodeAt(index), 16777619) >>> 0;
  }
  assert.equal(sum, 3342500339);
});

test('a RITC shows its own lines, and a line is found by the RITC or the serial number', () => {
  const rows = cessDirectoryRows();
  const ofRitc = (ritc) =>
    rows.filter((row) => cessDirectoryMatches(row, ritc)).map((row) => `${row.serialNo}@${row.rate}`);
  assert.deepEqual(ofRitc('08013210'), ['4.1@1']);
  assert.deepEqual(ofRitc('10063010'), ['1.2A@0', '1.2B@0', '1.6C@20']);
  assert.deepEqual(ofRitc('99999999'), []);
  assert.equal(rows.filter((row) => cessDirectoryMatches(row, '4.1')).length, 2);
  assert.equal(rows.filter((row) => cessDirectoryMatches(row, ' 15a ')).length, 7);
  assert.equal(cessDirectoryRows(), rows); // read once
});
