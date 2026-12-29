import { Router } from 'express';
import { asyncHandler } from '../../../core/http/index.js';
import { requireFormRight } from '../../../middlewares/formRights.middleware.js';
import * as exchangeRateSync from './exchangeRateSync.controller.js';

/**
 * The daily reading of the CBIC exchange rates from ICEGATE. Mounted at /api/settings/exchange-rates; the screen has a
 * right of its own in User Management.
 */
const router = Router();
const right = (action) => requireFormRight('Exchange Rate Sync', action);
const failure = { errorBody: (error) => ({ success: false, error: error.message }) };

// the popup after login: every signed-in user sees the rates in force, with or without a right on the screen
router.get('/notice', asyncHandler(exchangeRateSync.notice, failure));
router.get('/', right('view'), asyncHandler(exchangeRateSync.status, failure));
router.put('/', right('edit'), asyncHandler(exchangeRateSync.save, failure));
router.post('/run', right('edit'), asyncHandler(exchangeRateSync.runNow, failure));

export default router;
