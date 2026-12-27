// The reading of a shipment's papers as a background job: the server side that keeps the job (shipmentReadJobs.js)
// and the screen side that waits for it (frontend utils/shipmentReadJob.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { readJobFor, SERVER_STARTED_AT, startReadJob } from '../src/modules/ai-search/ai-extractor/shipmentReadJobs.js';
import { elapsedText, lostJobMessage, waitForShipmentRead } from '../../frontend/src/utils/shipmentReadJob.js';

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('a job answers at once, shows its steps, and ends with what was read', async () => {
  let finish;
  const job = startReadJob(7, 'The papers reached the server', (setStep) => {
    setStep('Claude is reading 2 documents');
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  await tick();
  assert.equal(readJobFor(job.id, 7).state, 'reading');
  assert.equal(readJobFor(job.id, 7).step, 'Claude is reading 2 documents');
  assert.equal(readJobFor(job.id, 7).result, undefined);
  finish({ success: true, data: { invoices: [1] } });
  await tick();
  const done = readJobFor(job.id, 7);
  assert.equal(done.state, 'done');
  assert.deepEqual(done.result, { success: true, data: { invoices: [1] } });
});

test('a reading that fails keeps its message; another user, or an unknown number, is told nothing', async () => {
  const job = startReadJob(7, 'start', async () => {
    throw new Error('Failed to read the documents using AI: no key');
  });
  await tick();
  assert.deepEqual(
    [readJobFor(job.id, 7).state, readJobFor(job.id, 7).error],
    ['failed', 'Failed to read the documents using AI: no key'],
  );
  assert.equal(readJobFor(job.id, 8), null);
  assert.equal(readJobFor('no-such-job', 7), null);
  assert.equal(readJobFor(undefined, 7), null);
});

const noWait = { wait: async () => {} };
const lost = (status, data) => Object.assign(new Error('Request failed'), { response: { status, data } });

test('the screen shows each step and gives the reading back when it is ready', async () => {
  const answers = [
    { state: 'reading', step: 'Claude is reading 4 documents' },
    { state: 'reading', step: 'Applying the Export AI Rules of X' },
    { state: 'done', result: { success: true, data: { invoices: [] } } },
  ];
  const steps = [];
  const reply = await waitForShipmentRead(
    { jobId: 'j1', serverStartedAt: 1 },
    async () => answers.shift(),
    (step) => steps.push(step),
    noWait,
  );
  assert.deepEqual(reply, { success: true, data: { invoices: [] } });
  assert.deepEqual(steps, ['Claude is reading 4 documents', 'Applying the Export AI Rules of X']);
});

test('a question without an answer is asked again: a short break in the connection does not lose the reading', async () => {
  const answers = [
    new Error('Network Error'),
    new Error('Network Error'),
    { state: 'done', result: { success: true, data: {} } },
  ];
  const steps = [];
  const ask = async () => {
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  const reply = await waitForShipmentRead({ jobId: 'j1', serverStartedAt: 1 }, ask, (step) => steps.push(step), noWait);
  assert.equal(reply.success, true);
  assert.deepEqual(steps, [
    'No answer from the server - asking again (1)',
    'No answer from the server - asking again (2)',
  ]);
});

test('a server that stays silent ends the wait with a plain message', async () => {
  await assert.rejects(
    waitForShipmentRead(
      { jobId: 'j1', serverStartedAt: 1 },
      async () => {
        throw new Error('Network Error');
      },
      () => {},
      noWait,
    ),
    /has not answered for about a minute/,
  );
});

test('a restarted server is named as the reason; a failed reading comes back as the old answer did', async () => {
  await assert.rejects(
    waitForShipmentRead(
      { jobId: 'j1', serverStartedAt: 1000 },
      async () => {
        throw lost(404, { serverStartedAt: 2000 });
      },
      () => {},
      noWait,
    ),
    /The server was restarted at .* while it was reading/,
  );
  assert.equal(
    lostJobMessage({ serverStartedAt: 1000 }, 1000),
    'The server no longer has this reading. Press Read again.',
  );
  // any other answer of the server (a fault, the session ended) is not asked again
  await assert.rejects(
    waitForShipmentRead(
      { jobId: 'j1' },
      async () => {
        throw lost(500, {});
      },
      () => {},
      noWait,
    ),
    /Request failed/,
  );
  const failed = await waitForShipmentRead(
    { jobId: 'j1' },
    async () => ({ state: 'failed', error: 'Failed to read the documents using AI: x' }),
    () => {},
    noWait,
  );
  assert.deepEqual(failed, { success: false, error: 'Failed to read the documents using AI: x' });
});

test('nobody waits any more (the window was closed): the wait ends quietly', async () => {
  let asked = 0;
  const reply = await waitForShipmentRead(
    { jobId: 'j1' },
    async () => {
      asked += 1;
      return { state: 'reading', step: 's' };
    },
    () => {},
    { ...noWait, isWanted: () => false },
  );
  assert.deepEqual([reply, asked], [null, 0]);
});

test('the time on the screen', () => {
  assert.deepEqual(
    [elapsedText(0), elapsedText(42000), elapsedText(125400), elapsedText(-5)],
    ['0:00', '0:42', '2:05', '0:00'],
  );
  assert.equal(typeof SERVER_STARTED_AT, 'number');
});
