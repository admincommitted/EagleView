import { Router } from 'express';
import { validate } from '../../../middlewares/validate.middleware.js';
import { forgetResults } from '../../../utils/common/sharedResult.js';
import { recordErrorAnswer, routeHandler } from '../shared/errorAnswers.js';
import {
  bulkUploadNotifications,
  createNotification,
  createNotificationDetail,
  deleteNotification,
  deleteNotificationDetail,
  listNotifications,
  notificationDetails,
  updateNotification,
  updateNotificationDetail,
} from './dutyNotification.controller.js';
import { bulkUploadSchema, dutyNotificationErrorBody } from './dutyNotification.validation.js';
import { RATE_NOTIFICATIONS_KEY } from '../tariff/tariff.service.js';

const router = Router();

// a change to the master: the Items tab's kept copy of the IGST / SWS rows is dropped, the next item reads it again
router.use(['/dutynotifs', '/dutynotifdetails'], (req, res, next) => {
  if (req.method !== 'GET') res.on('finish', () => forgetResults(RATE_NOTIFICATIONS_KEY));
  next();
});

router.get('/dutynotifs/:id/details', routeHandler(notificationDetails));
router.get('/dutynotifs/all', routeHandler(listNotifications));
router.post(
  '/dutynotifs/bulk-upload',
  validate({ body: bulkUploadSchema }, { errorBody: dutyNotificationErrorBody }),
  routeHandler(bulkUploadNotifications),
);
router.post('/dutynotifs', routeHandler(createNotification, recordErrorAnswer()));
router.put('/dutynotifs/:id', routeHandler(updateNotification, recordErrorAnswer()));
router.delete('/dutynotifs/:id', routeHandler(deleteNotification));
router.post('/dutynotifdetails', routeHandler(createNotificationDetail, recordErrorAnswer()));
router.put('/dutynotifdetails/:id', routeHandler(updateNotificationDetail, recordErrorAnswer()));
router.delete('/dutynotifdetails/:id', routeHandler(deleteNotificationDetail));

export default router;
