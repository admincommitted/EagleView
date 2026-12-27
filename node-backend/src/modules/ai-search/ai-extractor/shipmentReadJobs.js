import crypto from 'node:crypto';

// Reading the papers of a shipment takes a minute or two. The browser used to wait for the answer on one open
// request, and when that connection was cut on the way (a firewall, the internet line, a restart of this server) the
// operator only saw "Network Error" and the reading was lost. So a reading is a job now: the browser hands the papers
// over, gets a number back at once and asks every two seconds how far it is. The answer stays here for a while after
// it is ready, so a question that got lost costs nothing - the browser asks again.

const KEEP_FINISHED_MS = 15 * 60 * 1000;
const jobs = new Map();

// When this server process started. A browser asking about a job this process never had compares it with the time
// it was given at the start: another time means the server was restarted while it was reading.
export const SERVER_STARTED_AT = Date.now();

/**
 * Starts `work(setStep)` in the background and returns the job at once. `owner` is the user who asked - only that
 * user is told about it. `setStep('...')` is what the screen shows while it waits.
 */
export function startReadJob(owner, firstStep, work) {
  const job = {
    id: crypto.randomUUID(),
    owner: String(owner ?? ''),
    state: 'reading',
    step: firstStep,
    startedAt: Date.now(),
    finishedAt: null,
    result: null,
    error: '',
  };
  jobs.set(job.id, job);
  const setStep = (step) => {
    if (job.state === 'reading' && step) job.step = step;
  };
  Promise.resolve()
    .then(() => work(setStep))
    .then((result) => {
      job.state = 'done';
      job.result = result;
    })
    .catch((error) => {
      job.state = 'failed';
      job.error = (error && error.message) || String(error);
    })
    .finally(() => {
      job.finishedAt = Date.now();
      // unref: a job waiting to be forgotten must not keep the process alive at shutdown
      setTimeout(() => jobs.delete(job.id), KEEP_FINISHED_MS).unref();
    });
  return job;
}

/** The job as the screen reads it; null when this process has no such job of this user. */
export function readJobFor(id, owner) {
  const job = jobs.get(String(id || ''));
  if (!job || job.owner !== String(owner ?? '')) return null;
  return {
    state: job.state,
    step: job.step,
    seconds: Math.round(((job.finishedAt || Date.now()) - job.startedAt) / 1000),
    ...(job.state === 'done' && { result: job.result }),
    ...(job.state === 'failed' && { error: job.error }),
  };
}
