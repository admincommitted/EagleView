import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import {
  accept,
  accepted,
  changeAccept,
  changeRaise,
  pending,
  raise,
  raised,
  removeAccept,
  removeRaise,
} from './branchTransfer.controller.js';

// Inter Branch Transfer as on iCAFFE: the Raise and the Accept page of a bank or cash transfer (?kind=bank|cash)
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/branch-transfer/raised', handle(raised));
router.get('/branch-transfer/pending', handle(pending));
router.get('/branch-transfer/accepted', handle(accepted));
router.post('/branch-transfer/raise', handle(raise));
router.put('/branch-transfer/raise/:id', handle(changeRaise));
router.delete('/branch-transfer/raise/:id', handle(removeRaise));
router.post('/branch-transfer/accept/:id', handle(accept));
router.put('/branch-transfer/accept/:id', handle(changeAccept));
router.delete('/branch-transfer/accept/:id', handle(removeAccept));

export default router;
