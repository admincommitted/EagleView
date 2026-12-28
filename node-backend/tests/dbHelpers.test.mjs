// Two small helpers for MS SQL: a long list of ids asked for in pieces, and the column names of an index.
// Both come from screens that did not open on the office server (cost centre report, BE Amendments, Sales).
// Run: node --test tests/dbHelpers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { IDS_PER_QUERY, idChunks } from '../src/utils/db/idChunks.js';
import { keyColumnsOf } from '../src/utils/db/sqlServer.js';

test('a long id list comes in pieces that together are the whole list, in order', () => {
  const ids = Array.from({ length: 2500 }, (_, index) => index + 1);
  const pieces = idChunks(ids);
  assert.deepEqual(
    pieces.map((piece) => piece.length),
    [IDS_PER_QUERY, IDS_PER_QUERY, 500],
  );
  assert.deepEqual(pieces.flat(), ids);
});

test('a short list is one piece, no list is no piece (so no query is made at all)', () => {
  assert.deepEqual(idChunks([7, 8, 9]), [[7, 8, 9]]);
  assert.deepEqual(idChunks([]), []);
  assert.deepEqual(idChunks(null), []);
  assert.deepEqual(idChunks([1, 2, 3], 2), [[1, 2], [3]]);
});

test('the columns of an index are read from its column list', () => {
  assert.deepEqual(keyColumnsOf('status'), ['status']);
  assert.deepEqual(keyColumnsOf('kamId, status'), ['kamId', 'status']);
  assert.deepEqual(keyColumnsOf('[status] DESC, "beNo"'), ['status', 'beNo']);
  assert.deepEqual(keyColumnsOf('division, branchCode, docketDate'), ['division', 'branchCode', 'docketDate']);
  assert.deepEqual(keyColumnsOf(''), []);
});
