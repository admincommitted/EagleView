import { Router } from 'express';
import { asyncHandler } from '../../../core/http/index.js';
import { errorOnly, handleRoute } from '../shared/handleRoute.js';
import {
  deleteJob,
  esanchitDocuments,
  getJob,
  invoiceNoCheck,
  jobLogs,
  licenceHistory,
  listJobs,
  nextSequence,
  saveJob,
  schemeDays,
  updateSbNo,
} from './exportJob.controller.js';

const router = Router();

router.get('/next-sequence', handleRoute(nextSequence, { status: 200 }));
router.get('/licence-history', handleRoute(licenceHistory, { errorBody: errorOnly }));
router.get('/invoice-no-check', handleRoute(invoiceNoCheck, { errorBody: errorOnly }));
router.get('/esanchit-documents', handleRoute(esanchitDocuments, { errorBody: errorOnly }));
router.get('/scheme-days', handleRoute(schemeDays, { errorBody: errorOnly }));
router.post('/', asyncHandler(saveJob));
router.get('/:id', handleRoute(getJob, { errorBody: errorOnly }));
router.get('/', handleRoute(listJobs, { errorBody: errorOnly }));
router.get('/:id/logs', handleRoute(jobLogs));
router.post('/:id/sb-no', handleRoute(updateSbNo));
router.delete('/:id', handleRoute(deleteJob, { errorBody: errorOnly }));

export default router;
