// Watchdog for "the backend hangs": writes to the backend console
// - a call still running after 20 s (method, url, seconds) with the DB pool state (connections in use / waiting),
// - a call the browser gave up on (page refreshed / closed) after 5 s or more, and
// - a stall of the Node event loop (a long piece of work that held up every other call).
// Nothing is changed or stopped: these lines say which call was stuck the next time something hangs.
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { sequelize } from '../config/database.js';

const SLOW_MS = 20000;
const LEFT_MS = 5000;
const CHECK_EVERY_MS = 10000;
const LOOP_STALL_MS = 1000;

const running = new Map(); // id -> { method, url, startedAt, reported }
let lastId = 0;

function poolState() {
  const pool = sequelize.connectionManager && sequelize.connectionManager.pool;
  if (!pool) return 'pool -';
  // sequelize-pool: size = open connections, using = busy, waiting = calls waiting for a connection
  return `pool open ${pool.size} busy ${pool.using} waiting ${pool.waiting} (max ${pool.maxSize})`;
}

const seconds = (ms) => `${Math.round(ms / 100) / 10}s`;

export function slowRequestLog(req, res, next) {
  const id = ++lastId;
  const entry = { method: req.method, url: req.originalUrl.split('?')[0], startedAt: Date.now(), reported: false };
  running.set(id, entry);
  const done = () => {
    if (!running.delete(id)) return;
    const took = Date.now() - entry.startedAt;
    if (!res.writableFinished && took >= LEFT_MS) {
      console.warn(`[slow] ${entry.method} ${entry.url} - browser left after ${seconds(took)} (work went on) | ${poolState()}`);
    } else if (entry.reported) {
      console.warn(`[slow] ${entry.method} ${entry.url} finished after ${seconds(took)}`);
    }
  };
  res.on('finish', done);
  res.on('close', done);
  next();
}

const timer = setInterval(() => {
  const now = Date.now();
  for (const entry of running.values()) {
    if (entry.reported || now - entry.startedAt < SLOW_MS) continue;
    entry.reported = true;
    console.warn(`[slow] ${entry.method} ${entry.url} still running after ${seconds(now - entry.startedAt)} | ${poolState()}`);
  }
}, CHECK_EVERY_MS);
timer.unref();

const loopDelay = monitorEventLoopDelay({ resolution: 50 });
loopDelay.enable();
const loopTimer = setInterval(() => {
  const worstMs = loopDelay.max / 1e6;
  if (worstMs >= LOOP_STALL_MS) console.warn(`[slow] event loop was blocked for ${seconds(worstMs)} | ${poolState()}`);
  loopDelay.reset();
}, CHECK_EVERY_MS);
loopTimer.unref();
