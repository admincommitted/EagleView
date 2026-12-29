import os from 'node:os';

// How much memory this server process holds, for the log and for Settings. The office server once restarted in the
// middle of a run of AI readings (27-Dec-2026): PM2 was told to restart the process above 1 GB, and nothing in the log
// said how close it was. Now the log has a line every hour, a line when the process grows past a mark, and a line
// around every AI reading - so the next question about memory has figures to go by.

const MB = 1024 * 1024;
const HOUR_MS = 60 * 60 * 1000;
const CHECK_EVERY_MS = 60 * 1000;
const MARK_STEP_MB = 250; // a line each time the process is this much bigger than at the last line
const FIRST_MARK_MB = 750;
const STARTED_AT = Date.now();

const megabytes = (bytes) => Math.round(bytes / MB);

/** The memory of this process and of the PC, in MB. */
export function memoryNow() {
  const used = process.memoryUsage();
  return {
    rssMb: megabytes(used.rss),
    heapUsedMb: megabytes(used.heapUsed),
    heapTotalMb: megabytes(used.heapTotal),
    buffersMb: megabytes((used.external || 0) + (used.arrayBuffers || 0)),
    pcTotalMb: megabytes(os.totalmem()),
    pcFreeMb: megabytes(os.freemem()),
  };
}

/** One line for the log: "[Memory] <what>: 612 MB held (heap 410 of 520, buffers 35), PC 9,200 of 16,000 MB free". */
export function memoryLine(what) {
  const now = memoryNow();
  return `[Memory] ${what}: ${now.rssMb} MB held (heap ${now.heapUsedMb} of ${now.heapTotalMb}, buffers ${now.buffersMb}), PC ${now.pcFreeMb} of ${now.pcTotalMb} MB free`;
}

// the ceiling PM2 was started with for this process (ecosystem.config.cjs: max_memory_restart), in MB; 0 when the
// server runs without PM2 or without a ceiling
function pm2CeilingMb() {
  try {
    const ceiling = Number(JSON.parse(process.env.pm2_env || '{}').max_memory_restart);
    return Number.isFinite(ceiling) && ceiling > 0 ? megabytes(ceiling) : 0;
  } catch {
    return 0;
  }
}

/** What Settings shows an admin: since when the process runs, what it holds, and the ceiling PM2 restarts it at. */
export function serverHealth() {
  return {
    startedAt: new Date(STARTED_AT).toISOString(),
    upMinutes: Math.round((Date.now() - STARTED_AT) / 60000),
    node: process.version,
    pm2CeilingMb: pm2CeilingMb(),
    ...memoryNow(),
  };
}

/** Starts the memory lines of the log. Call once, when the server listens. */
export function startMemoryLog() {
  console.log(memoryLine('server started'));
  const ceiling = pm2CeilingMb();
  if (ceiling) console.log(`[Memory] PM2 restarts this process above ${ceiling} MB (ecosystem.config.cjs)`);
  let nextMark = FIRST_MARK_MB;
  let lastHourly = Date.now();
  const timer = setInterval(() => {
    const { rssMb } = memoryNow();
    if (rssMb >= nextMark) {
      console.warn(memoryLine(`grown past ${nextMark} MB`));
      nextMark = rssMb + MARK_STEP_MB;
    } else if (Date.now() - lastHourly >= HOUR_MS) {
      console.log(memoryLine('hourly'));
      lastHourly = Date.now();
      // back down: the marks start again from where the process is now
      if (rssMb + MARK_STEP_MB < nextMark) nextMark = Math.max(FIRST_MARK_MB, rssMb + MARK_STEP_MB);
    }
  }, CHECK_EVERY_MS);
  timer.unref();
}
