import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { create, getOne, getParties, preview, remove } from './csrPosting.controller.js';

// CSR Posting: the parties of a fortnight, a posted CSR, the preview, Post CSR and Delete CSR. The fixed paths stand
// before the one with an id.
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/csr-posting/parties', handle(getParties));
router.post('/csr-posting/preview', handle(preview));
router.get('/csr-posting/:id', handle(getOne));
router.post('/csr-posting', handle(create));
router.delete('/csr-posting/:id', handle(remove));

export default router;
