import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import {
  changeOneClub,
  changePosting,
  createOneClub,
  createPosting,
  getClubs,
  getInvoicesToClub,
  getOneClub,
  previewPosting,
  removeOneClub,
  removePosting,
} from './remittanceClubbing.controller.js';

// Remittance (Clubbing & Posting): the clubbing (step 1) and its posting (step 2). The fixed path stands before the
// one with an id.
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/remittance-clubbing', handle(getClubs));
router.get('/remittance-clubbing/invoices', handle(getInvoicesToClub));
router.get('/remittance-clubbing/:id', handle(getOneClub));
router.post('/remittance-clubbing', handle(createOneClub));
router.put('/remittance-clubbing/:id', handle(changeOneClub));
router.delete('/remittance-clubbing/:id', handle(removeOneClub));
router.post('/remittance-clubbing/:id/preview', handle(previewPosting));
router.post('/remittance-clubbing/:id/posting', handle(createPosting));
router.put('/remittance-clubbing/:id/posting', handle(changePosting));
router.delete('/remittance-clubbing/:id/posting', handle(removePosting));

export default router;
