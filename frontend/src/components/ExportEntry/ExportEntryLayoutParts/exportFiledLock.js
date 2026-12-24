import toast from 'react-hot-toast';
import { askText } from '../../common/askConfirm';

const FILED_STATUSES = ['Filed', 'Accepted', 'Amended'];

export const isFiledSb = (job) => Boolean(job?.id) && FILED_STATUSES.includes(String(job.icegateStatus || ''));

// Opened for a change on this screen: by Amend in the job list (_amend) or by the button in the top bar (_amendMode)
const isOpenedHere = (job) => Boolean(job._amend || job._amendMode);

export const isLockedSb = (job) => isFiledSb(job) && !job.amendUnlockedAt && !isOpenedHere(job);

export const LOCKED_SB_MESSAGE = 'This SB was sent to ICEGATE and is locked. Click "Unlock for amendment" (top bar) to change it.';

// What a save sends so that the server opens the job (the server keeps who and when, and writes it in the job log)
export const unlockFields = (job) => (isFiledSb(job) && isOpenedHere(job)
  ? { _amendMode: true, _amendReason: job._amendReason || job._amend?.amendReason || '' }
  : {});

// Asks for the reason and answers the job opened for the change, or null when the operator changed his mind. A job with
// an SB No is opened as an amendment, so "Send to ICEGATE" files the amendment and not a second Shipping Bill.
export async function unlockSb(job) {
  const reason = await askText({
    title: 'Unlock for amendment',
    message: `This SB was ${job.icegateStatus} on ICEGATE (${job.icegateUniqueId || ''}).\nUnlock it to make a change?`,
    label: 'Reason (goes to the job log)',
    required: true,
    okLabel: 'Unlock',
  });
  if (reason === null) return null;
  const amendReason = String(reason).trim();
  const hasSbNo = Boolean(String(job.sbNo || job.sbNumber || '').trim());
  toast(hasSbNo ? 'Unlocked - make the change, Save, then Send to ICEGATE files the amendment' : 'Unlocked - make the change and Save. The SB No is not back yet: send it again only if ICEGATE rejected it.', { icon: '🔓', duration: 7000 });
  return {
    _amendMode: true,
    _amendReason: amendReason,
    ...(hasSbNo ? { _amend: { amendmentType: 'General', amendReason } } : {}),
  };
}

// After the filing the job is closed again
export function closeUnlock(job) {
  for (const key of ['_amend', '_amendMode', '_amendReason', 'amendUnlockedAt', 'amendUnlockedBy']) delete job[key];
  return job;
}
