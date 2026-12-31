// A task given while the field app is closed or without internet: the phone asks for it later (GET /agents).
// And a phone without internet is on duty all the same: No Signal, not Offline.
// Run: node --test tests/fieldOpenTask.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FieldAgent } from '../src/models/index.js';
import { silentStatus } from '../src/modules/field-tracking/agentStatus.js';
import { assignTask, completeTask, listAgents } from '../src/modules/field-tracking/fieldTracking.service.js';

const agent = { id: 'FB-05', name: 'Test', role: 'Airport Runner', status: 'Idle', currentLocation: 'Terminal 3' };
const askedByPhone = async (row) => (await listAgents({ agent: row })).data[0];

/** What the work writes to the agent, without a database. */
async function savedBy(row, work) {
  const saved = [];
  const { update, findByPk } = FieldAgent;
  FieldAgent.update = async (values) => saved.push(values);
  FieldAgent.findByPk = async () => row;
  try {
    await work();
  } finally {
    Object.assign(FieldAgent, { update, findByPk });
  }
  return saved;
}

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60000);

test('a silent phone on duty has no signal; an ended duty and a day of silence are Offline', () => {
  assert.equal(silentStatus({ status: 'In Transit', lastSeen: minutesAgo(20) }), 'No Signal');
  assert.equal(silentStatus({ status: 'No Signal', lastSeen: minutesAgo(300) }), 'No Signal');
  assert.equal(silentStatus({ status: 'No Signal', lastSeen: minutesAgo(25 * 60) }), 'Offline');
  assert.equal(silentStatus({ status: 'Offline', lastSeen: minutesAgo(20) }), 'Offline');
});

test('a task marked done by the office does not change a duty without signal', async () => {
  const statusAfter = async (status) =>
    (await savedBy({ ...agent, status }, () => completeTask('FB-05', null)))[0].status;
  assert.equal(await statusAfter('No Signal'), 'No Signal');
  assert.equal(await statusAfter('In Transit'), 'Idle');
});

test('the own phone gets its open task with place, priority and time', async () => {
  const task = { agentId: 'FB-05', task: 'Airport cargo', location: 'Terminal 3', priority: 'Urgent' };
  const [saved] = await savedBy(agent, () => assignTask(task, null));
  assert.deepEqual((await askedByPhone({ ...agent, ...saved })).openTask, {
    title: 'Airport cargo',
    location: 'Terminal 3',
    priority: 'Urgent',
    assignedAt: saved.taskAssignedAt,
  });
});

test('a done task or none is no open task', async () => {
  assert.equal((await askedByPhone({ ...agent, currentTask: 'Airport cargo', taskStatus: 'Done' })).openTask, null);
  assert.equal((await askedByPhone({ ...agent, currentTask: 'None', taskStatus: 'N/A' })).openTask, null);
});

test('a task from before the new columns, without a place', async () => {
  const row = { ...agent, currentTask: 'Old task', taskStatus: 'Pending', currentLocation: 'Location Unknown' };
  const { openTask } = await askedByPhone(row);
  assert.equal(openTask.priority, 'Normal');
  assert.equal(openTask.location, '');
});
