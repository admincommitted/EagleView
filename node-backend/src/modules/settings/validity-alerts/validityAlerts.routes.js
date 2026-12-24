import { Router } from 'express';
import { asyncHandler } from '../../../core/http/index.js';
import { requireFormRight } from '../../../middlewares/formRights.middleware.js';
import * as validity from './validityAlerts.controller.js';

/**
 * The list of validity dates and who is told. Mounted at /api/settings/validity-alerts. The "Validity Alerts" screen
 * has a right of its own in User Management, so the check is made on that screen and not on Settings as a whole.
 */
const router = Router();
const right = (action) => requireFormRight('Validity Alerts', action);
const failure = { errorBody: (error) => ({ success: false, error: error.message }) };

router.get('/', right('view'), asyncHandler(validity.list, failure));
router.get('/recipients', right('view'), asyncHandler(validity.recipients, failure));
router.put('/mail', right('edit'), asyncHandler(validity.saveMail, failure));
router.post('/run', right('edit'), asyncHandler(validity.runNow, failure));
router.post('/test', right('edit'), asyncHandler(validity.test, failure));
router.post('/', right('create'), asyncHandler(validity.add, failure));
router.put('/:id', right('edit'), asyncHandler(validity.update, failure));
router.delete('/:id', right('delete'), asyncHandler(validity.remove, failure));

export default router;
