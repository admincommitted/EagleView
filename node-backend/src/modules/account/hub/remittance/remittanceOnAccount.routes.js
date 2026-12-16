import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import {
  changeOne,
  createOne,
  getOne,
  getRemittanceBills,
  getRemittances,
  previewOne,
} from './remittanceOnAccount.controller.js';

// Remittance (On Account): a foreign-currency receipt or payment. The fixed paths stand before the one with an id.
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/remittance-on-account', handle(getRemittances));
router.get('/remittance-on-account/bills', handle(getRemittanceBills));
router.post('/remittance-on-account/preview', handle(previewOne));
router.get('/remittance-on-account/:id', handle(getOne));
router.post('/remittance-on-account', handle(createOne));
router.put('/remittance-on-account/:id', handle(changeOne));

export default router;
