// The memory figures the server writes to its log and shows an admin (src/utils/serverHealth.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryLine, memoryNow, serverHealth } from '../src/utils/serverHealth.js';

test('the memory of the process and of the PC is given in whole megabytes', () => {
  const now = memoryNow();
  for (const key of ['rssMb', 'heapUsedMb', 'heapTotalMb', 'buffersMb', 'pcTotalMb', 'pcFreeMb']) {
    assert.equal(Number.isInteger(now[key]), true, key);
  }
  assert.ok(now.rssMb > 0 && now.rssMb < now.pcTotalMb);
  assert.ok(now.heapUsedMb <= now.heapTotalMb);
});

test('a log line says what happened and what is held', () => {
  assert.match(
    memoryLine('AI reading ended'),
    /^\[Memory\] AI reading ended: \d+ MB held \(heap \d+ of \d+, buffers \d+\), PC \d+ of \d+ MB free$/,
  );
});

test('the ceiling PM2 restarts the process at is read from what PM2 hands over, 0 without PM2', () => {
  const before = process.env.pm2_env;
  try {
    delete process.env.pm2_env;
    assert.equal(serverHealth().pm2CeilingMb, 0);
    process.env.pm2_env = JSON.stringify({ max_memory_restart: 3 * 1024 * 1024 * 1024 });
    assert.equal(serverHealth().pm2CeilingMb, 3072);
    process.env.pm2_env = 'not json';
    assert.equal(serverHealth().pm2CeilingMb, 0);
  } finally {
    if (before === undefined) delete process.env.pm2_env;
    else process.env.pm2_env = before;
  }
  const health = serverHealth();
  assert.match(health.startedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(health.upMinutes >= 0);
});
