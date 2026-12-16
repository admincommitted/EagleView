// The last steps of a job save (Bill of Entry / Shipping Bill), once the rows are written.
import { ApiError } from '../../core/http/index.js';

const READ_BACK_TRIES = 2;

/**
 * Rolls a failed save back without letting the rollback speak over the error that caused it. A transaction whose
 * commit failed is already finished and cannot be rolled back; Sequelize says so with an error of its own, and the
 * operator then read "cannot be rolled back" instead of what really went wrong.
 */
export async function rollbackQuietly(transaction) {
  try {
    await transaction.rollback();
  } catch {
    /* nothing left to undo */
  }
}

/**
 * Reads the saved job back for the screen. By now the job IS in the database, so a failure here (a busy server, a
 * lost connection) must not be answered as "not saved": the operator would save again and make a second job.
 * The read is tried once more; if it still fails the answer says the job was saved and carries what the screen needs
 * to carry on with the same job (`saved: true`, and in `data` its id, number and save stamp).
 */
export async function readBackSavedJob(read, { jobNo, data, label }) {
  let lastError;
  for (let attempt = 0; attempt < READ_BACK_TRIES; attempt += 1) {
    try {
      return await read();
    } catch (error) {
      lastError = error;
    }
  }
  console.error(`[${label}] job ${jobNo} was saved but could not be read back:`, lastError && lastError.message);
  const error =
    `Job ${jobNo} WAS SAVED, but the server could not send it back to this screen (it was busy).` +
    ' Do not save it again from here: re-open the job from Job Query.';
  throw new ApiError(500, error, { body: { success: false, saved: true, error, data } });
}
