import { ApiError, ApiResponse } from '../../../core/http/index.js';
import * as poService from './po.service.js';

const HTTP_SERVER_ERROR = 500;

/** What the approval links / e-mails need to know about the request that triggered them. */
const requestInfoOf = (req) => ({
  hostname: req.hostname,
  origin: req.headers.origin,
  localPort: req.socket && req.socket.localPort,
  user: req.user, // the logged-in user (id, email, username, role) - saved as the PO's creator
});

export async function listPurchaseOrders(req, res) {
  ApiResponse.send(res, await poService.listPurchaseOrders(req.query));
}

export async function createPurchaseOrder(req, res) {
  ApiResponse.send(res, await poService.createPurchaseOrder(req.body, req.file, requestInfoOf(req)));
}

/** GET /api/po/approval-contact - the e-mail / WhatsApp an approval request goes to (department-wise when poId is given). */
export async function approvalContact(req, res) {
  ApiResponse.send(res, await poService.approvalContact(req.query.poId));
}

/** PUT /api/po/:id - the PO changed before the director decided; a new approval request goes out. */
export async function updatePurchaseOrder(req, res) {
  ApiResponse.send(res, await poService.updatePurchaseOrder(req.params.id, req.body, req.file, requestInfoOf(req)));
}

export async function monthWiseExpenses(req, res) {
  ApiResponse.send(res, await poService.monthWiseExpenses(req.query.year));
}

export async function categoryWiseExpenses(req, res) {
  ApiResponse.send(res, await poService.categoryWiseExpenses(req.query.year));
}

export async function receiveItem(req, res) {
  ApiResponse.send(res, await poService.receiveItem(req.params.id));
}

export async function searchItemHistory(req, res) {
  ApiResponse.send(res, await poService.searchItemHistory(req.query.q));
}

export async function getPurchaseOrder(req, res) {
  ApiResponse.send(res, await poService.getPurchaseOrder(req.params.id));
}

export async function deletePurchaseOrder(req, res) {
  ApiResponse.send(res, await poService.deletePurchaseOrder(req.params.id));
}

// the page of a public link call; a refused link shows its reason on the same kind of page
async function sendLinkPage(res, buildPage) {
  try {
    res.send(await buildPage());
  } catch (error) {
    if (error instanceof ApiError) {
      return res.status(error.statusCode).send(poService.linkProblemPageOf('Link cannot be used', error.message));
    }
    console.error(error);
    return res.status(HTTP_SERVER_ERROR).send(poService.linkProblemPageOf('Something went wrong', 'Please try again, or open the PO in EagleView.'));
  }
}

/**
 * GET /api/po/:id/action - the signed Approve / Reject / Hold link from the e-mail / WhatsApp. app.js mounts it
 * before the login check (the director opens it without logging in). It only shows a confirm page.
 */
export function publicActionHandler(req, res) {
  return sendLinkPage(res, () => poService.linkActionPage(req.params.id, req.query));
}

/** POST /api/po/:id/action?... - the confirm button of that page: saves the decision (form field "remarks"). */
export function publicConfirmHandler(req, res) {
  return sendLinkPage(res, () => poService.applyLinkAction(req.params.id, req.query, req.body));
}

export async function decideFromPortal(req, res) {
  const approver = {
    role: String((req.user && req.user.role) || '').toLowerCase(),
    actorName: (req.user && (req.user.email || req.user.username)) || 'USER',
  };
  ApiResponse.send(res, await poService.decideFromPortal(req.params.id, req.body, approver));
}

export async function resendApprovalRequest(req, res) {
  ApiResponse.send(res, await poService.resendApprovalRequest(req.params.id, requestInfoOf(req)));
}
