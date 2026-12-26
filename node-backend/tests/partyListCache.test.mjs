// The full party list is slow to read, so the server keeps one copy. These checks need no database (the SELECTs are
// answered here): the list is read again only when a party table has changed, and nobody waits while it is.
//   node --test tests/partyListCache.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { sequelize } from '../src/config/database.js';
import { clearPartyCache, partyCacheReady } from '../src/modules/master/party/party.service.js';

const ELEVEN_MINUTES_MS = 11 * 60 * 1000;

const tables = { parties: [{ id: 1, name: 'ACME EXPORTS' }], markFails: false };
const asked = { lists: 0, marks: 0 };
let listReads = Promise.resolve();

sequelize.query = async (sql) => {
  if (sql.includes('sys.columns')) return [{ name: 'id' }, { name: 'name' }];
  if (sql.includes('count_big')) {
    asked.marks += 1;
    if (tables.markFails) throw new Error('no answer');
    return [{ t: 'Parties', n: String(tables.parties.length), i: tables.parties.at(-1).id, u: null }];
  }
  if (sql.startsWith('SELECT * FROM Parties')) {
    asked.lists += 1;
    await listReads;
    return tables.parties.map((party) => ({ ...party }));
  }
  return [];
};

const namesIn = (cache) => JSON.parse(cache.cjson).map((party) => party.name);
const backgroundWork = () => new Promise((resolve) => setTimeout(resolve, 50));

test('the party list is read again only when a party table has changed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });

  const first = await partyCacheReady();
  assert.deepEqual(namesIn(first), ['ACME EXPORTS']);
  assert.equal(asked.lists, 1);

  // inside 10 minutes nothing at all is asked of the database
  const marksSoFar = asked.marks;
  assert.equal(await partyCacheReady(), first);
  assert.equal(asked.marks, marksSoFar);

  // later, with nothing changed: one quick look, no new read
  t.mock.timers.tick(ELEVEN_MINUTES_MS);
  assert.equal(await partyCacheReady(), first);
  await backgroundWork();
  assert.equal(asked.marks, marksSoFar + 1);
  assert.equal(asked.lists, 1);

  // a party added outside this server: the copy in hand goes out at once, the new list follows
  tables.parties.push({ id: 2, name: 'ZENITH IMPEX' });
  let letListThrough;
  listReads = new Promise((resolve) => (letListThrough = resolve));
  t.mock.timers.tick(ELEVEN_MINUTES_MS);
  assert.equal(await partyCacheReady(), first, 'nobody waits for the new list');
  await backgroundWork();
  assert.equal(asked.lists, 2, 'the new list is being read');
  assert.equal(await partyCacheReady(), first, 'still the copy in hand while it is read');
  letListThrough();
  await backgroundWork();
  assert.deepEqual(namesIn(await partyCacheReady()), ['ACME EXPORTS', 'ZENITH IMPEX']);
  assert.equal(asked.lists, 2);
});

test('a party saved here is in the very next list', async () => {
  listReads = Promise.resolve();
  const before = asked.lists;
  tables.parties.push({ id: 3, name: 'ORBIT CARGO' });
  clearPartyCache();
  assert.ok(namesIn(await partyCacheReady()).includes('ORBIT CARGO'));
  assert.equal(asked.lists, before + 1);
});

test('when the tables cannot be looked at, the list is read again in the background', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const inHand = await partyCacheReady();
  const before = asked.lists;
  tables.markFails = true;
  t.mock.timers.tick(ELEVEN_MINUTES_MS);
  assert.equal(await partyCacheReady(), inHand);
  await backgroundWork();
  assert.equal(asked.lists, before + 1);
  tables.markFails = false;
});
