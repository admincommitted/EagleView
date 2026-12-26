import { Router } from 'express';
import { asyncHandler } from '../../../core/http/index.js';
import { requireAdmin } from '../../../middlewares/auth.middleware.js';
import {
  accessRead,
  accessSave,
  mailboxList,
  mailList,
  mailRead,
  settingsList,
  settingsRemove,
  settingsSave,
  settingsTest,
} from './exportMail.controller.js';

// Customs > Export > AI Read Documents > "From the mailbox" (read only)
const router = Router();

router.get('/mailboxes', asyncHandler(mailboxList));
router.get('/list', asyncHandler(mailList));
router.get('/read', asyncHandler(mailRead));

// Settings > Email > Mailboxes for export documents: only an admin sees or changes the list
router.get('/settings', requireAdmin, asyncHandler(settingsList));
router.post('/settings', requireAdmin, asyncHandler(settingsSave));
router.delete('/settings/:id', requireAdmin, asyncHandler(settingsRemove));
router.post('/settings/:id/test', requireAdmin, asyncHandler(settingsTest));

// User Management: which mailboxes a user may read
router.get('/access', requireAdmin, asyncHandler(accessRead));
router.put('/access', requireAdmin, asyncHandler(accessSave));

export default router;
