import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { addBook, cancel, query, uncancel } from './chequeManagement.controller.js';

// Cheque Book Management as on iCAFFE: Add New Cheque(s), Query, Cancel Cheque and Un-Cancel Cheque
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/cheque-management/cheques', handle(query));
router.post('/cheque-management/books', handle(addBook));
router.post('/cheque-management/cancel', handle(cancel));
router.post('/cheque-management/uncancel', handle(uncancel));

export default router;
