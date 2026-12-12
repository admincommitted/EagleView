import { Router } from 'express';
import { asyncHandler } from '../../../core/http/index.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import { failureBody } from '../shared/orderedChecks.js';
import {
  checkOnScreen,
  createManifest,
  downloadFiling,
  getManifest,
  housesFromDockets,
  listManifests,
  makeFile,
  newManifestDefaults,
  readReply,
  removeManifest,
  updateManifest,
  writeIgmToDockets,
} from './consolManifest.controller.js';
import { docketHousesQuerySchema, manifestBodySchema, replyBodySchema } from './consolManifest.validation.js';

/**
 * /api/consol-manifest - Freight > Air Consol Manifest (CGM).
 * The fixed paths come before /:id, so "defaults" or "check" is never read as a manifest id.
 */
const router = Router();
const failureAnswer = { errorBody: (error) => ({ success: false, error: error.message }) };

router.get('/', asyncHandler(listManifests, failureAnswer));
router.get('/defaults', asyncHandler(newManifestDefaults, failureAnswer));
router.get(
  '/houses-from-dockets',
  validate({ query: docketHousesQuerySchema }, failureBody),
  asyncHandler(housesFromDockets, failureAnswer),
);
router.post('/check', asyncHandler(checkOnScreen, failureAnswer));
router.get('/filings/:filingId/download', asyncHandler(downloadFiling, failureAnswer));
router.post(
  '/filings/:filingId/reply',
  validate({ body: replyBodySchema }, failureBody),
  asyncHandler(readReply, failureAnswer),
);
router.post('/', validate({ body: manifestBodySchema }, failureBody), asyncHandler(createManifest, failureAnswer));
router.get('/:id', asyncHandler(getManifest, failureAnswer));
router.put('/:id', validate({ body: manifestBodySchema }, failureBody), asyncHandler(updateManifest, failureAnswer));
router.delete('/:id', asyncHandler(removeManifest, failureAnswer));
router.post('/:id/file', asyncHandler(makeFile, failureAnswer));
router.post('/:id/igm-to-dockets', asyncHandler(writeIgmToDockets, failureAnswer));

export default router;
