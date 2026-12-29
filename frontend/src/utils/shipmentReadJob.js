// The reading of a shipment's papers is a job on the server (a minute or two). The screen starts it and then asks
// every two seconds how far it is. A question that gets no answer is simply asked again, so a short break in the
// connection no longer loses the reading; and when it does fail, the message says at which point.

export const POLL_MS = 2000;
// questions in a row without any answer before the screen gives up (about a minute without the server)
const MAX_MISSES = 25;
const MAX_WAIT_MS = 12 * 60 * 1000;

const clockOf = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

// The server does not know the job: restarted in between (its start time changed), or it forgot a very old one.
export const lostJobMessage = (answer, startedWith) =>
  answer && answer.serverStartedAt && answer.serverStartedAt !== startedWith
    ? `The server was restarted at ${clockOf(answer.serverStartedAt)} while it was reading, so this reading is lost. Press Read again. If it happens again, tell the administrator: the server log says why it restarted.`
    : 'The server no longer has this reading. Press Read again.';

/** "0:42" */
export const elapsedText = (ms) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

/**
 * Waits for the job `started` ({ jobId, serverStartedAt }) and gives the server's reading back, in the shape the old
 * single request answered: { success, data, ... } or { success: false, error }. `ask(jobId)` asks the server once;
 * `onStep(text)` is told what to show. Gives null when `isWanted()` says nobody waits any more (window closed).
 */
export async function waitForShipmentRead(started, ask, onStep, { isWanted = () => true, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), now = () => Date.now() } = {}) {
  const since = now();
  let misses = 0;
  for (;;) {
    await wait(POLL_MS);
    if (!isWanted()) return null;
    let answer;
    try {
      answer = await ask(started.jobId);
    } catch (error) {
      const status = error && error.response && error.response.status;
      if (status === 404) throw new Error(lostJobMessage(error.response.data, started.serverStartedAt));
      // any other answer of the server (session ended, a fault) is final; only silence is asked again
      if (status) throw error;
      misses += 1;
      if (misses > MAX_MISSES) throw new Error('The server has not answered for about a minute. Check the internet connection, then press Read again.');
      onStep(`No answer from the server - asking again (${misses})`);
      continue;
    }
    misses = 0;
    if (answer.state === 'done') return answer.result;
    if (answer.state === 'failed') return { success: false, error: answer.error };
    onStep(answer.step);
    if (now() - since > MAX_WAIT_MS) throw new Error('The reading took more than 12 minutes and was given up. Press Read again.');
  }
}
