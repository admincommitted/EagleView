import { ConflictError } from '../../../core/http/index.js';
import { JobTimeline } from '../../../models/index.js';
import { isFiledStatus } from '../import-job/importJobRecord.js';
import { parseExtra } from './exportJobRecord.js';

// A Shipping Bill that went to ICEGATE is locked, as a Bill of Entry is: a save must not quietly change what was
// filed. "Unlock for amendment" (or Amend in the job list) opens it until the next filing. Who opened it and when is
// kept with the form fields in additionalData; only the server writes it.
const UNLOCKED_AT = 'amendUnlockedAt';
const UNLOCKED_BY = 'amendUnlockedBy';

/** Takes the unlock request off the payload (every key left on it would become a column) and answers it. */
export function takeUnlockRequest(payload) {
  if (!payload) return { asked: false, reason: '' };
  const request = {
    asked: payload._amendMode === true || payload._amendMode === 'true',
    reason: String(payload._amendReason || '').trim(),
  };
  for (const key of ['_amendMode', '_amendReason', UNLOCKED_AT, UNLOCKED_BY]) delete payload[key];
  return request;
}

/** Refuses a change of a filed job that nobody unlocked; true when this save is the one that unlocks it. */
export function checkFiledSbIsUnlocked(existingJob, request) {
  if (!existingJob || !isFiledStatus(existingJob.icegateStatus)) return false;
  if (parseExtra(existingJob.additionalData)[UNLOCKED_AT]) return false;
  if (request.asked) return true;
  const error =
    `This SB was ${existingJob.icegateStatus} on ICEGATE (${existingJob.icegateUniqueId || ''}) and is locked.` +
    ' Your changes were NOT saved. Use "Unlock for amendment" (top bar) or Amend in the job list to change it.';
  throw new ConflictError(error, { body: { success: false, locked: true, error } });
}

/** Stamps the unlock on the job being saved and writes it in the job log. */
export async function recordSbUnlock(existingJob, payload, request, user, transaction) {
  const by = (user && (user.username || user.name)) || '';
  payload[UNLOCKED_AT] = new Date().toISOString();
  payload[UNLOCKED_BY] = by;
  await JobTimeline.create(
    {
      module: 'EXPORT',
      jobId: String(existingJob.id),
      eventType: 'UNLOCK',
      message:
        `Unlocked for amendment after ${existingJob.icegateStatus} (${existingJob.icegateUniqueId || ''})` +
        (request.reason ? `: ${request.reason}` : ''),
      author: by,
    },
    { transaction },
  );
}

/** The next filing closes the job again. Changes and returns the additionalData object. */
export function closeSbUnlock(extra) {
  delete extra[UNLOCKED_AT];
  delete extra[UNLOCKED_BY];
  return extra;
}
