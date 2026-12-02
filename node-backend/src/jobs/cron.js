// Every timed background job of the backend runs through here (node-cron), instead of each module keeping its own
// setInterval. Each job:
//   - never runs twice at the same time: a run still busy when the next is due makes that next one skip (with
//     setInterval a stuck SFTP / ICEGATE call piled up runs that held database connections and slowed the screens)
//   - logs a failure once, and again only when the message changes or the job works again (no log flood)
//   - logs a run that took long, so a slow job is easy to spot
// India time is used for the schedules.
import cron from 'node-cron';

const TIMEZONE = 'Asia/Kolkata';
const SLOW_RUN_MS = 30 * 1000;

const jobs = new Map();

/**
 * Adds a job: addCronJob({ name, schedule, run, firstRunAfterMs })
 *   schedule        - a cron expression, e.g. '*\/5 * * * *' = every 5 minutes, '0 *\/6 * * *' = every 6 hours
 *   run             - async () => {} ; a thrown error is logged, the next run happens as normal
 *   firstRunAfterMs - optional: also run once this long after the server starts (for jobs with a long schedule)
 */
export function addCronJob({ name, schedule, run, firstRunAfterMs }) {
  if (jobs.has(name)) return jobs.get(name);
  const job = { name, schedule, running: false, lastStart: null, lastMs: null, lastError: null, runs: 0, skipped: 0 };

  job.tick = async () => {
    if (job.running) {
      job.skipped += 1;
      console.warn(`[Cron] ${name}: the previous run is still busy (started ${job.lastStart.toLocaleTimeString('en-IN')}) - this one is skipped`);
      return;
    }
    job.running = true;
    job.lastStart = new Date();
    try {
      await run();
      if (job.lastError) console.log(`[Cron] ${name}: working again`);
      job.lastError = null;
    } catch (error) {
      const message = (error && error.message) || String(error);
      if (message !== job.lastError) console.warn(`[Cron] ${name}: ${message}`);
      job.lastError = message;
    } finally {
      job.running = false;
      job.runs += 1;
      job.lastMs = Date.now() - job.lastStart.getTime();
      if (job.lastMs > SLOW_RUN_MS) console.log(`[Cron] ${name} took ${Math.round(job.lastMs / 1000)} s`);
    }
  };

  job.task = cron.schedule(schedule, job.tick, { name, timezone: TIMEZONE });
  if (firstRunAfterMs) setTimeout(job.tick, firstRunAfterMs).unref();
  jobs.set(name, job);
  return job;
}

/** What every job is doing (for a status screen / a quick check in the console). */
export function cronJobStatus() {
  return [...jobs.values()].map(({ name, schedule, running, lastStart, lastMs, lastError, runs, skipped }) => ({
    name,
    schedule,
    running,
    lastStart,
    lastMs,
    lastError,
    runs,
    skipped,
  }));
}

/** Stops every job (server shut-down). */
export function stopCronJobs() {
  for (const job of jobs.values()) job.task.stop();
  jobs.clear();
}
