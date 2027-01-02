// The window shown once, right after a NEW export job is saved: the number the job was given. The green note at the
// corner of the screen is gone in a few seconds and is easily missed; the number is what the operator works with next.
// A job that already had its number (a later Save) gets no window, only the usual note.

/** What the window says: { title, message, big, okLabel }; null when there is nothing to tell. */
export function jobSavedNotice(job, wasNew) {
  const jobNo = String((job && job.jobNo) || '').trim();
  if (!wasNew || !jobNo || jobNo.toUpperCase() === 'DRAFT') return null;
  return {
    title: 'Job saved',
    message: 'The job is saved. Its job number is:',
    big: jobNo,
    okLabel: 'OK',
  };
}
