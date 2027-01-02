// Who has a job open right now (utils/customs/jobPresence.js): a screen says which job it has open and is told who
// else has it. Nothing is written to the database.
import { BadRequestError } from '../../../core/http/index.js';
import { createJobPresence, jobIdOf, jobKindOf, screenIdOf } from '../../../utils/customs/jobPresence.js';
import { checkJobRight } from '../shared/jobRights.js';

const presence = createJobPresence();

const nameOf = (user) => (user && (user.username || user.name || user.email)) || 'Another user';
const badRequest = (message) => new BadRequestError(message, { body: { success: false, error: message } });

// the job side of the address, checked against the caller's right to see those jobs
async function kindOf(req) {
  const kind = jobKindOf(req.params.kind);
  if (!kind) throw badRequest('Unknown kind of job');
  await checkJobRight(req.user, kind, 'view', (message) => ({ success: false, error: message }));
  return kind;
}

function screenOf(req) {
  const screenId = screenIdOf((req.body && req.body.screen) || req.query.screen);
  if (!screenId) throw badRequest('The screen id is missing');
  return screenId;
}

function jobOf(req) {
  const jobId = jobIdOf(req.params.jobId);
  if (!jobId) throw badRequest('The job id is missing');
  return jobId;
}

/** POST /api/job-presence/:kind/:jobId { screen }: this screen has the job open; answers who else has it. */
export async function openJob(req, res) {
  const kind = await kindOf(req);
  const user = req.user || {};
  const others = presence.open({
    kind,
    jobId: jobOf(req),
    screenId: screenOf(req),
    userId: user.id,
    user: nameOf(user),
  });
  res.json({ success: true, others });
}

/** DELETE /api/job-presence/:kind/:jobId?screen=: this screen let the job go. */
export async function closeJob(req, res) {
  const kind = await kindOf(req);
  presence.close({ kind, jobId: jobOf(req), screenId: screenOf(req) });
  res.json({ success: true });
}

/** GET /api/job-presence/:kind?screen=: every job of that kind that is open somewhere else: { jobId: [...] }. */
export async function openJobs(req, res) {
  const kind = await kindOf(req);
  const user = req.user || {};
  res.json({
    success: true,
    open: presence.openJobs(kind, { screenId: screenIdOf(req.query.screen), userId: user.id }),
  });
}
