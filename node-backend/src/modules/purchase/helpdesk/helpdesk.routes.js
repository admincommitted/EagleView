import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { UPLOADS_DIR } from '../../../config/env.js';
import { ApiResponse, asyncHandler } from '../../../core/http/index.js';
import * as helpdesk from './helpdesk.service.js';

/**
 * /api/helpdesk - the Help Desk. It is open to every logged-in user (raising a ticket needs no right); what a user
 * may see and do is decided inside the service: his own tickets, the tickets of the categories he resolves, or all
 * of them for the incharge (admin, or the Edit right of "Help Desk" in User Management).
 */
const HELPDESK_UPLOADS_DIR = path.join(UPLOADS_DIR, 'helpdesk');
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES_AT_ONCE = 6;
const HTTP_CREATED = 201;
const IMAGE_OR_PDF_RE = /^(image\/|application\/pdf)/;

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(HELPDESK_UPLOADS_DIR, { recursive: true });
      cb(null, HELPDESK_UPLOADS_DIR);
    },
    filename: (req, file, cb) =>
      cb(
        null,
        `ticket_${Date.now()}_${Math.round(Math.random() * 1e6)}` +
          path
            .extname(file.originalname || '')
            .toLowerCase()
            .replace(/[^.a-z0-9]/g, ''),
      ),
  }),
  limits: { fileSize: MAX_FILE_BYTES },
  fileFilter: (req, file, cb) => cb(null, IMAGE_OR_PDF_RE.test(file.mimetype || '')),
});
const filesOf = (req) =>
  (req.files || []).map((file) => ({ name: file.originalname, url: '/uploads/helpdesk/' + file.filename }));
const send = (work, status) => asyncHandler(async (req, res) => ApiResponse.send(res, await work(req), status));

const router = Router();

router.get(
  '/me',
  send((req) => helpdesk.me(req.user)),
);
router.get(
  '/users',
  send((req) => helpdesk.users(req.user)),
);
router.get(
  '/assets',
  send((req) => helpdesk.assetsToPick(req.user, req.query)),
);
router.get(
  '/summary',
  send((req) => helpdesk.summary(req.query)),
);
router.put(
  '/settings',
  send((req) => helpdesk.saveSettings(req.user, req.body)),
);

router.post(
  '/categories',
  send((req) => helpdesk.saveCategory(req.user, null, req.body), HTTP_CREATED),
);
router.put(
  '/categories/:categoryId',
  send((req) => helpdesk.saveCategory(req.user, req.params.categoryId, req.body)),
);
router.delete(
  '/categories/:categoryId',
  send((req) => helpdesk.deleteCategory(req.user, req.params.categoryId)),
);

router.get(
  '/tickets',
  send((req) => helpdesk.listTickets(req.app, req.user, req.query)),
);
router.post(
  '/tickets',
  upload.array('files', MAX_FILES_AT_ONCE),
  send((req) => helpdesk.createTicket(req.app, req.user, req.body, filesOf(req)), HTTP_CREATED),
);
router.get(
  '/tickets/:id',
  send((req) => helpdesk.getTicket(req.user, req.params.id)),
);
router.put(
  '/tickets/:id',
  send((req) => helpdesk.changeTicket(req.app, req.user, req.params.id, req.body)),
);
router.post(
  '/tickets/:id/purchase',
  send((req) => helpdesk.linkPurchase(req.app, req.user, req.params.id, req.body), HTTP_CREATED),
);
router.delete(
  '/tickets/:id/files/:fileId',
  send((req) => helpdesk.removeFile(req.user, req.params.id, req.params.fileId)),
);
router.get(
  '/my-assets',
  send((req) => helpdesk.myAssets(req.user)),
);
router.get(
  '/assets/:assetId/tickets',
  send((req) => helpdesk.assetTickets(req.user, req.params.assetId)),
);
router.post(
  '/tickets/:id/comments',
  upload.array('files', MAX_FILES_AT_ONCE),
  send((req) => helpdesk.addComment(req.app, req.user, req.params.id, req.body, filesOf(req)), HTTP_CREATED),
);
router.post(
  '/tickets/:id/status',
  send((req) => helpdesk.changeStatus(req.app, req.user, req.params.id, req.body)),
);
router.post(
  '/tickets/:id/assign',
  send((req) => helpdesk.assign(req.app, req.user, req.params.id, req.body)),
);

export default router;
