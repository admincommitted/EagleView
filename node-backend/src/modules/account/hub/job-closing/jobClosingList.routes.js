import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { close, open, search } from './jobClosingList.controller.js';

// Job Closing as on iCAFFE: Search, Closed and Open
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/job-closing/jobs', handle(search));
router.post('/job-closing/close', handle(close));
router.post('/job-closing/open', handle(open));

export default router;
