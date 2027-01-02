import { Router } from 'express';
import { handleRoute } from '../shared/handleRoute.js';
import { closeJob, openJob, openJobs } from './jobPresence.controller.js';

const router = Router();

router.get('/:kind', handleRoute(openJobs));
router.post('/:kind/:jobId', handleRoute(openJob));
router.delete('/:kind/:jobId', handleRoute(closeJob));

export default router;
