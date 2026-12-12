import { Router } from 'express';
import { asyncHandler } from '../../../core/http/index.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { failureBody } from '../shared/orderedChecks.js';
import {
  blsFromDockets,
  checkOnScreen,
  createJob,
  downloadFiling,
  fetchReply,
  getJob,
  listJobs,
  makeFile,
  markAccepted,
  newJobDefaults,
  readReply,
  removeJob,
  sendFiling,
  signFiling,
  updateJob,
} from './csn.controller.js';
import { docketBlsQuerySchema, jobBodySchema, replyBodySchema } from './csn.validation.js';

/**
 * /api/csn - Freight > SCMTR CSN (Cargo Summary Notification, sea).
 * The fixed paths come before /:id, so "defaults" or "check" is never read as a CSN id.
 */
const router = Router();
const failureAnswer = { errorBody: (error) => ({ success: false, error: error.message }) };

router.get('/', asyncHandler(listJobs, failureAnswer));
router.get('/defaults', asyncHandler(newJobDefaults, failureAnswer));
router.get(
  '/bls-from-dockets',
  validate({ query: docketBlsQuerySchema }, failureBody),
  asyncHandler(blsFromDockets, failureAnswer),
);
router.post('/check', asyncHandler(checkOnScreen, failureAnswer));
router.get('/filings/:filingId/download', asyncHandler(downloadFiling, failureAnswer));
router.post(
  '/filings/:filingId/reply',
  validate({ body: replyBodySchema }, failureBody),
  asyncHandler(readReply, failureAnswer),
);
// straight to ICEGATE: the file signed with the DSC token (to check, or to send) and the answer asked back
router.post('/filings/:filingId/sign', asyncHandler(signFiling, failureAnswer));
router.post('/filings/:filingId/send', asyncHandler(sendFiling, failureAnswer));
router.post('/filings/:filingId/fetch-reply', asyncHandler(fetchReply, failureAnswer));
router.post('/', validate({ body: jobBodySchema }, failureBody), asyncHandler(createJob, failureAnswer));
router.get('/:id', asyncHandler(getJob, failureAnswer));
router.put('/:id', validate({ body: jobBodySchema }, failureBody), asyncHandler(updateJob, failureAnswer));
router.delete('/:id', asyncHandler(removeJob, failureAnswer));
router.post('/:id/file', asyncHandler(makeFile, failureAnswer));
router.post('/:id/accepted', asyncHandler(markAccepted, failureAnswer));

export default router;
