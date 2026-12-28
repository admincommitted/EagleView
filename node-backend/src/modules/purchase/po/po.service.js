import { Op } from 'sequelize';
import { ApiError, BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../../core/http/index.js';
import { Department, POItem, PurchaseOrder, User, Vendor, sequelize } from '../../../models/index.js';
import { ensureColumns } from '../../../utils/db/ensureColumns.js';
import { sendMail } from '../../../utils/integrations/mailer.js';
import { sendMessage as sendWhatsappMessage } from '../../../utils/integrations/WhatsappWebService.js';
import {
  LEGACY_LINKS_VALID_UNTIL,
  actionSignature,
  approvalLinkBase,
  directorEmail,
  directorPhone,
  frontendOriginOf,
  networkAddressOf,
  signatureMatches,
} from './shared/approvalLinks.js';
import {
  actionResultPage,
  approvalWhatsappItemLine,
  approvalWhatsappText,
  confirmActionPage,
  linkProblemPage,
  poApprovalMail,
} from './shared/approvalMessages.js';
import { poDecisionMail } from './shared/decisionMail.js';
import { ourGst } from '../../account/gst-invoice/shared/ourCompany.js';
import { quoteFileUrl } from './shared/quoteUpload.js';
import { allowEmptyDepartmentCodes } from '../../master/department/departmentCodeIndex.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DECIDED_STATUSES = ['Approved', 'Rejected'];
// a PO can still be changed while the director has not decided
const EDITABLE_STATUSES = ['Draft', 'Pending Approval', 'Hold'];
const PORTAL_DECISIONS = ['Approved', 'Rejected', 'Hold'];
const APPROVER_ROLES = ['admin', 'director'];
const LINK_ACTIONS = {
  Approve: { status: 'Approved', remarksPrefix: 'APPROVED BY: ' },
  Reject: { status: 'Rejected', remarksPrefix: 'REJECTED BY: ' },
  Hold: { status: 'Hold', remarksPrefix: 'ON HOLD BY: ' },
};
const MAX_REMARKS_LENGTH = 500;
const MIN_SEARCH_LENGTH = 2;
const HISTORY_ROWS = 50;
const HISTORY_SUGGESTIONS = 8;
const HTTP_GONE = 410;
const NO_DIRECTOR_EMAIL = 'e-mail NOT sent: no director e-mail id in Settings > Purchase Order approval';
const NO_DIRECTOR_PHONE ='Director WhatsApp number not set (DIRECTOR_PHONE in .env or App Setting PO_DIRECTOR_PHONE)';

const errorBody = (message) => ({ body: { error: message } });
const mailFrom = () => `"EagleView ERP" <${process.env.SMTP_USER}>`;
const round2 = (value) => Math.round(value * 100) / 100;

async function syncAddOnly(model) {
  try {
    await model.sync();
    await ensureColumns(model);
  } catch (error) {
    console.warn('[PO] sync warning:', error.message);
  }
}

/** Startup: creates the vendor / department / PO tables and adds missing columns (add-only, never rebuilds a table). */
export async function initPurchaseOrderTables() {
  await Promise.all([Vendor, Department, PurchaseOrder, POItem].map(syncAddOnly));
  // a department may be saved without a code, as many as needed (see departmentCodeIndex.js)
  try {
    const result = await allowEmptyDepartmentCodes(sequelize);
    if (result.changed) console.log('[PO] Departments.code: empty codes allowed', JSON.stringify(result));
  } catch (error) {
    console.warn('[PO] Departments.code index:', error.message);
  }
}

const PAGE_SIZES = [25, 50, 100, 200, 500];
const ALL = 'All';

// the where of the PO list: status / branch ("All" = any) and a search in the PO number or the vendor name
function poListWhere({ search, status, branch }) {
  const where = {};
  if (status && status !== ALL) where.status = String(status);
  if (branch && branch !== ALL) where.branch = String(branch);
  const text = String(search || '').trim();
  if (text) {
    const like = { [Op.like]: '%' + text.replace(/[%_[]/g, (character) => '[' + character + ']') + '%' };
    where[Op.or] = [{ poNumber: like }, { '$Vendor.vendorName$': like }];
  }
  return where;
}

/**
 * GET /api/po
 *   without page: every PO with its vendor and items (the dashboards that count them)
 *   with page (1 = first) and pageSize (25 / 50 / 100 / 200 / 500), optional search / status / branch: only that page,
 *   newest first, as { rows, total, page, pageSize } - the database filters and counts, the screen gets one page
 */
export async function listPurchaseOrders(query = {}) {
  const itemInclude = [{ model: Department, as: 'Department', attributes: ['id', 'name'] }];
  if (query.page === undefined) {
    return PurchaseOrder.findAll({ include: [Vendor, { model: POItem, as: 'items', include: itemInclude }], order: [['createdAt', 'DESC']] });
  }
  const pageSize = PAGE_SIZES.includes(Number(query.pageSize)) ? Number(query.pageSize) : PAGE_SIZES[0];
  const where = poListWhere(query);
  // the vendor is joined for the search; the items are read afterwards for the page only (a joined hasMany would
  // break LIMIT / OFFSET)
  const total = await PurchaseOrder.count({ where, include: [{ model: Vendor, attributes: [] }] });
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, parseInt(query.page, 10) || 1), lastPage);
  const orders = await PurchaseOrder.findAll({
    where,
    include: [Vendor],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: pageSize,
    offset: (page - 1) * pageSize,
    subQuery: false,
  });
  const items = orders.length ? await POItem.findAll({ where: { PO_ID: orders.map((po) => po.id) }, include: itemInclude, order: [['id', 'ASC']] }) : [];
  const rows = orders.map((po) => ({ ...po.get({ plain: true }), items: items.filter((item) => item.PO_ID === po.id).map((item) => item.get({ plain: true })) }));
  return { rows, total, page, pageSize };
}

function lineAmounts(item) {
  const base = Number(item.quantity) * Number(item.unitPrice);
  const gstAmount = base * (Number(item.gstRate || 0) / 100);
  return { base, gstAmount, lineTotal: base + gstAmount };
}

const grandTotalOf = (items) => items.reduce((total, item) => total + lineAmounts(item).lineTotal, 0);

/** PO-<year>-0001, following the last PO when it is of this year. */
async function nextPoNumber() {
  const year = new Date().getFullYear();
  const lastPo = await PurchaseOrder.findOne({ order: [['id', 'DESC']] });
  let serial = 1;
  if (lastPo && lastPo.poNumber) {
    const parts = lastPo.poNumber.split('-');
    if (parts.length === 3 && Number(parts[1]) === year) serial = parseInt(parts[2], 10) + 1;
  }
  return `PO-${year}-${String(serial).padStart(4, '0')}`;
}

// the earlier purchase orders of an item (not this PO, not Rejected / Draft - so a PO still waiting for approval
// counts too): last price / date / vendor / status, how often, the lowest price
async function purchaseHistoryOf(itemName, currentPoId) {
  const rows = await POItem.findAll({
    where: { itemName, PO_ID: { [Op.ne]: currentPoId } },
    include: [
      {
        model: PurchaseOrder,
        attributes: ['poNumber', 'date', 'createdAt', 'status'],
        where: { status: { [Op.notIn]: ['Rejected', 'Draft'] } },
        include: [{ model: Vendor, attributes: ['vendorName'] }],
      },
    ],
    order: [[PurchaseOrder, 'date', 'DESC'], ['id', 'DESC']],
    limit: HISTORY_ROWS,
    subQuery: false,
  });
  if (!rows.length) return null;
  const lastOrder = rows[0].PurchaseOrder;
  return {
    lastPrice: Number(rows[0].unitPrice),
    lastDate: lastOrder.date || lastOrder.createdAt,
    lastVendor: lastOrder.Vendor ? lastOrder.Vendor.vendorName : '',
    lastPoNumber: lastOrder.poNumber,
    lastStatus: lastOrder.status,
    timesBought: rows.length,
    lowestPrice: Math.min(...rows.map((row) => Number(row.unitPrice))),
  };
}

async function purchaseHistoryByName(items, poId) {
  const historyByName = {};
  for (const item of items) {
    if (!(item.itemName in historyByName)) historyByName[item.itemName] = await purchaseHistoryOf(item.itemName, poId);
  }
  return historyByName;
}

const EMAIL_ADDRESS_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const splitList = (value) =>
  String(value || '')
    .split(/[,;]/)
    .map((entry) => entry.trim())
    .filter(Boolean);

async function itemDepartmentsOf(items) {
  const deptIds = [...new Set((items || []).map((item) => Number(item.departmentId)).filter(Boolean))];
  const deptNames = [...new Set((items || []).map((item) => String(item.department || '').trim()).filter(Boolean))];
  const conditions = [
    ...(deptIds.length ? [{ id: { [Op.in]: deptIds } }] : []),
    ...(deptNames.length ? [{ name: { [Op.in]: deptNames } }] : []),
  ];
  if (!conditions.length) return [];
  return Department.findAll({ where: { [Op.or]: conditions } });
}

/**
 * Resolves approval e-mails and WhatsApp numbers from the departments on the PO items.
 * Falls back to global PO Director settings only when no department contact is configured.
 */
async function resolveApprovalContacts(items) {
  const departments = await itemDepartmentsOf(items);
  const emails = [];
  const seenEmails = new Set();
  const phones = [];
  const seenPhones = new Set();

  for (const dept of departments) {
    for (const addr of splitList(dept.head_email)) {
      const lower = addr.toLowerCase();
      if (EMAIL_ADDRESS_RE.test(addr) && !seenEmails.has(lower)) {
        seenEmails.add(lower);
        emails.push(addr);
      }
    }
    for (const num of splitList(dept.head_number)) {
      if (!seenPhones.has(num)) {
        seenPhones.add(num);
        phones.push(num);
      }
    }
  }

  if (!emails.length) {
    for (const addr of splitList(await directorEmail())) {
      const lower = addr.toLowerCase();
      if (EMAIL_ADDRESS_RE.test(addr) && !seenEmails.has(lower)) {
        seenEmails.add(lower);
        emails.push(addr);
      }
    }
  }
  if (!phones.length) {
    const fallbackPhone = await directorPhone();
    for (const num of splitList(fallbackPhone)) {
      if (!seenPhones.has(num)) {
        seenPhones.add(num);
        phones.push(num);
      }
    }
  }
  return { emails, phones };
}

// the approval e-mail of a PO (kind: new / reminder / updated): { subject, html } with the price history of every item
/**
 * The approval request mail (kind: new / reminder / updated) to department head e-mail(s) (or fallback director e-mail):
 * the Approve / Reject / Hold links of a mail are signed for its own id, so the PO later shows which id decided (not
 * all of them). Returns the note the screen shows; no e-mail id saved: nothing is sent.
 */
async function sendApprovalMails({ po, vendor, items, linkBase, kind = 'new', emails }) {
  const recipients = emails && emails.length ? emails : (await resolveApprovalContacts(items)).emails;
  if (!recipients.length) return NO_DIRECTOR_EMAIL;
  const company = await ourGst().catch(() => null);
  const historyByName = await purchaseHistoryByName(items, po.id);
  const sent = [];
  const failed = [];
  for (const recipient of recipients) {
    try {
      const mail = poApprovalMail({ po, vendor, items, historyByName, linkBase, directorEmail: recipient, company, kind });
      await sendMail({ from: mailFrom(), to: recipient, ...mail });
      sent.push(recipient);
    } catch (error) {
      console.error('Email error:', error);
      failed.push(recipient + ' FAILED: ' + error.message);
    }
  }
  return [sent.length && 'e-mail sent to ' + sent.join(', '), failed.length && 'e-mail to ' + failed.join('; ')].filter(Boolean).join('; ');
}

// the logged-in user who raises a PO (name / e-mail from the Users table; the token only has the basics)
async function creatorOf(user) {
  if (!user || !user.id) return {};
  const row = await User.findByPk(user.id, { attributes: ['id', 'email', 'username', 'fullName'] }).catch(() => null);
  return {
    createdById: user.id,
    createdByName: (row && (row.fullName || row.username)) || user.username || null,
    createdByEmail: (row && row.email) || user.email || null,
  };
}

/**
 * After a decision: the mail to whoever raised the PO (approved / rejected / on hold, by which id, the remark, the
 * items and a link to the PO). A PO raised before creators were saved, or by a user without an e-mail id, gets none.
 * A failed mail never undoes the decision - it is only logged.
 */
async function mailCreatorAboutDecision(poId, { decidedBy, note }) {
  try {
    const po = await PurchaseOrder.findByPk(poId, { include: [{ model: POItem, as: 'items' }, { model: Vendor }] });
    if (!po || !po.createdByEmail) return;
    const appBase = String(po.appUrl || frontendOriginOf(null, networkAddressOf('localhost'))).replace(/\/+$/, '');
    const mail = poDecisionMail({
      po,
      vendor: po.Vendor,
      items: po.items || [],
      decidedBy,
      note,
      poLink: appBase + '/po-view/' + po.id,
      company: await ourGst().catch(() => null),
    });
    await sendMail({ from: mailFrom(), to: po.createdByEmail, ...mail });
  } catch (error) {
    console.error('[PO] decision mail to the creator not sent:', error.message);
  }
}

async function approvalLinkContext(requestInfo) {
  const networkAddress = networkAddressOf(requestInfo.hostname);
  const origin = frontendOriginOf(requestInfo.origin, networkAddress);
  const linkBase = await approvalLinkBase(requestInfo.localPort, networkAddress);
  return { origin, linkBase };
}

async function sendApprovalWhatsapp({ po, vendor, items, backendUrl, kind = 'new', phones }) {
  try {
    const targets = phones && phones.length ? phones : (await resolveApprovalContacts(items)).phones;
    if (!targets.length) throw new Error(NO_DIRECTOR_PHONE);
    const itemsString = items.map(approvalWhatsappItemLine).join('\n');
    const sent = [];
    const failed = [];
    let lastStatus = null;
    for (const phone of targets) {
      try {
        const message = approvalWhatsappText({ po, vendor, itemsString, backendUrl, directorPhone: phone, kind });
        lastStatus = await sendWhatsappMessage(phone, message);
        sent.push(phone);
      } catch (err) {
        console.error('WhatsApp send error:', err);
        failed.push(`${phone} FAILED: ${err.message}`);
      }
    }
    const note = [sent.length && 'WhatsApp sent to ' + sent.join(', '), failed.length && 'WhatsApp ' + failed.join('; ')].filter(Boolean).join('; ');
    return { note, waStatus: lastStatus };
  } catch (error) {
    console.error('WhatsApp block error:', error);
    return { note: 'WhatsApp NOT sent: ' + error.message };
  }
}

async function createItems(poId, items, transaction) {
  const deptIds = [...new Set(items.map((item) => Number(item.departmentId)).filter(Boolean))];
  const deptById = new Map();
  if (deptIds.length) {
    const depts = await Department.findAll({ where: { id: { [Op.in]: deptIds } }, transaction });
    for (const dept of depts) deptById.set(dept.id, dept);
  }
  const saved = [];
  for (const item of items) {
    const departmentId = item.departmentId ? Number(item.departmentId) : null;
    const deptRow = departmentId ? deptById.get(departmentId) : null;
    const rawDept = item.department || item.Department?.name || '';
    const department = deptRow ? deptRow.name : (rawDept ? String(rawDept).trim() : null);
    const rawEmp = item.employeeName ?? item.employee_name ?? '';
    const employeeName = rawEmp ? String(rawEmp).trim().toUpperCase() : null;
    const created = await POItem.create(
      {
        PO_ID: poId,
        itemName: String(item.itemName || '').trim().toUpperCase(), // kept in capitals, whatever the caller sent
        departmentId: deptRow ? deptRow.id : departmentId,
        department,
        employeeName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        gstRate: item.gstRate || 0,
        gstAmount: lineAmounts(item).gstAmount,
      },
      { transaction },
    );
    saved.push(created.get({ plain: true }));
  }
  return saved;
}

/**
 * A new purchase order (Pending Approval) with its items; the director gets the approval request by e-mail and
 * WhatsApp with signed Approve / Reject (/ Hold) links.
 */
export async function createPurchaseOrder(form, quoteFile, requestInfo) {
  const { vendorId, justification, branch, category, priority, items } = form;
  const parsedItems = JSON.parse(items);
  const grandTotal = grandTotalOf(parsedItems);
  const po = await PurchaseOrder.create({
    poNumber: await nextPoNumber(),
    date: new Date(),
    VendorID: vendorId,
    totalAmount: grandTotal,
    status: 'Pending Approval',
    submittedAt: new Date(),
    justification,
    branch,
    category,
    priority,
    quoteFilePath: quoteFileUrl(quoteFile),
    ...(await creatorOf(requestInfo.user)),
    appUrl: requestInfo.origin || null,
  });
  const savedItems = await createItems(po.id, parsedItems);

  const vendor = await Vendor.findByPk(vendorId);
  const { linkBase: backendUrl } = await approvalLinkContext(requestInfo);
  const contacts = await resolveApprovalContacts(savedItems);
  const mailNote = await sendApprovalMails({ po, vendor, items: savedItems, linkBase: backendUrl, emails: contacts.emails });
  const whatsapp = await sendApprovalWhatsapp({ po, vendor, items: savedItems, backendUrl, phones: contacts.phones });
  const message = 'PO ' + po.poNumber + ' sent for approval: ' + mailNote + '; ' + whatsapp.note;
  // the id and number let the screen that asked for the PO (a Help Desk ticket) keep a link to it
  return { success: true, message, waStatus: whatsapp.waStatus, poId: po.id, poNumber: po.poNumber };
}

function approvedOrdersOfYear(yearValue) {
  const year = parseInt(yearValue, 10) || new Date().getFullYear();
  return PurchaseOrder.findAll({
    where: { status: 'Approved', date: { [Op.between]: [`${year}-01-01`, `${year}-12-31`] } },
    attributes: ['date', 'category', 'totalAmount'],
  });
}

/** Approved PO spend of the year, month by month (Admin dashboard chart). */
export async function monthWiseExpenses(yearValue) {
  const sums = Array.from({ length: 12 }, () => 0);
  for (const order of await approvedOrdersOfYear(yearValue)) {
    const month = new Date(order.date).getMonth();
    if (month >= 0) sums[month] += Number(order.totalAmount) || 0;
  }
  return MONTHS.map((month, index) => ({ month, expense: round2(sums[index]) }));
}

/** Approved PO spend of the year by category, largest first (Admin dashboard chart). */
export async function categoryWiseExpenses(yearValue) {
  const sums = {};
  for (const order of await approvedOrdersOfYear(yearValue)) {
    const category = order.category || 'Other';
    sums[category] = (sums[category] || 0) + (Number(order.totalAmount) || 0);
  }
  return Object.entries(sums)
    .map(([category, expense]) => ({ category, expense: round2(expense) }))
    .sort((a, b) => b.expense - a.expense);
}

/** Marks a PO item as received into stock (Asset Management > Inward). */
export async function receiveItem(itemId) {
  const item = await POItem.findByPk(itemId, { include: [{ model: PurchaseOrder }] });
  if (!item) throw new NotFoundError('PO item not found', errorBody('PO item not found'));
  if (item.PurchaseOrder && item.PurchaseOrder.status !== 'Approved') {
    throw new BadRequestError('PO is not approved', errorBody('PO is not approved'));
  }
  if (item.isReceived) throw new ConflictError('Item already received', errorBody('Item already received'));
  await item.update({ isReceived: true, receivedAt: new Date() });
  return { success: true, item };
}

/** Item name suggestions with the last purchase (one per name, newest first). */
export async function searchItemHistory(searchValue) {
  const search = String(searchValue || '').trim();
  if (search.length < MIN_SEARCH_LENGTH) return [];
  const rows = await POItem.findAll({
    where: { itemName: { [Op.like]: `%${search}%` } },
    include: [{ model: PurchaseOrder, attributes: ['poNumber', 'createdAt'] }],
    order: [['createdAt', 'DESC']],
    limit: HISTORY_ROWS,
  });
  const seen = new Set();
  const suggestions = [];
  for (const row of rows) {
    const key = row.itemName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      itemName: row.itemName,
      unitPrice: row.unitPrice,
      gstRate: row.gstRate,
      lastPurchased: row.PurchaseOrder ? row.PurchaseOrder.createdAt : row.createdAt,
      poNumber: row.PurchaseOrder ? row.PurchaseOrder.poNumber : '',
    });
    if (suggestions.length >= HISTORY_SUGGESTIONS) break;
  }
  return suggestions;
}

export async function getPurchaseOrder(poId) {
  const po = await PurchaseOrder.findByPk(poId, {
    include: [
      { model: POItem, as: 'items', include: [{ model: Department, as: 'Department', attributes: ['id', 'name'] }] },
      { model: Vendor },
    ],
  });
  if (!po) throw new NotFoundError('PO not found', errorBody('PO not found'));
  return po;
}

export async function deletePurchaseOrder(poId) {
  const po = await PurchaseOrder.findByPk(poId);
  if (!po) throw new NotFoundError('PO not found', errorBody('PO not found'));
  await po.destroy();
  return { success: true, message: 'PO deleted successfully' };
}

// a link carries the approval round it was sent for (r); a link of an earlier round (the PO was modified since)
// or without one (sent before rounds existed, only good while the PO was never modified) is refused
function assertLinkIsGenuine(po, query) {
  const signature = String(query.sig || '');
  const expiresAt = parseInt(query.exp, 10) || 0;
  const linkRound = parseInt(query.r, 10) || 0;
  if (expiresAt && expiresAt * 1000 < Date.now()) {
    throw new ApiError(HTTP_GONE, 'This approval link has expired. Please open the PO in EagleView ERP.');
  }
  if (!expiresAt && Date.now() > LEGACY_LINKS_VALID_UNTIL) {
    throw new ApiError(HTTP_GONE, 'This approval link is too old. Please open the PO in EagleView ERP.');
  }
  const expected = actionSignature(po.id, query.action, expiresAt, String(query.by || ''), linkRound || undefined);
  if (!signatureMatches(signature, expected)) {
    throw new ForbiddenError('This approval link is not valid. Please open the PO in EagleView ERP.');
  }
  const currentRound = po.approvalRound || 1;
  if ((linkRound || 1) !== currentRound) {
    throw new ApiError(
      HTTP_GONE,
      `PO ${po.poNumber} was changed after this e-mail was sent, and a new approval request went out. Please use the latest e-mail.`,
    );
  }
}

// the PO of a genuine link that may still be decided, or the page that says why not
async function linkedPurchaseOrder(poId, query) {
  const isKnownAction = typeof query.action === 'string' && Object.hasOwn(LINK_ACTIONS, query.action);
  if (!isKnownAction) throw new BadRequestError('Invalid action');
  const po = await PurchaseOrder.findByPk(poId, { include: [{ model: Vendor }, { model: POItem, as: 'items' }] });
  if (!po) throw new NotFoundError('Purchase Order not found');
  assertLinkIsGenuine(po, query);
  if (DECIDED_STATUSES.includes(po.status)) {
    return { page: linkProblemPage(`Already ${po.status.toLowerCase()}`, `PO ${po.poNumber} is already ${po.status}. No change made.`) };
  }
  if (po.status === 'Draft') {
    return { page: linkProblemPage('Not sent for approval', `PO ${po.poNumber} is a draft - it was not sent for approval.`) };
  }
  return { po };
}

/**
 * GET: the Approve / Reject / Hold link from the e-mail / WhatsApp (opened without login). Nothing changes here: it
 * shows a confirm page, because mail virus scanners open the links of a mail on their own. A refused link throws an
 * ApiError whose message is the text to show.
 */
export async function linkActionPage(poId, query) {
  const { po, page } = await linkedPurchaseOrder(poId, query);
  return page || confirmActionPage(po, query.action);
}

/** POST: the confirm button of that page - saves the decision with the optional remark. */
export async function applyLinkAction(poId, query, body = {}) {
  const { po, page } = await linkedPurchaseOrder(poId, query);
  if (page) return page;
  const decidedBy = query.by ? String(query.by) : 'DIRECT LINK';
  const note = String(body.remarks || '')
    .trim()
    .slice(0, MAX_REMARKS_LENGTH);
  const linkAction = LINK_ACTIONS[query.action];
  po.status = linkAction.status;
  po.directorRemarks = linkAction.remarksPrefix + decidedBy + (note ? ' - ' + note : '');
  po.actionAt = new Date();
  await po.save();
  await mailCreatorAboutDecision(po.id, { decidedBy, note });
  return actionResultPage(po, query.action);
}

/** Approve / reject / hold from the PO Approval page (a logged-in admin or director). */
export async function decideFromPortal(poId, body, { role, actorName }) {
  if (!APPROVER_ROLES.includes(role)) {
    throw new ForbiddenError(
      'Only an admin or director can approve purchase orders',
      errorBody('Only an admin or director can approve purchase orders'),
    );
  }
  const { status, remarks } = body || {};
  if (!PORTAL_DECISIONS.includes(status)) {
    throw new BadRequestError(
      'status must be Approved, Rejected or Hold',
      errorBody('status must be Approved, Rejected or Hold'),
    );
  }
  const po = await PurchaseOrder.findByPk(poId);
  if (!po) throw new NotFoundError('PO not found', errorBody('PO not found'));
  // same rule as the e-mail links: an approved or rejected PO is final; a draft was not sent for approval
  if (DECIDED_STATUSES.includes(po.status)) {
    const message = `PO ${po.poNumber} is already ${po.status}`;
    throw new ConflictError(message, errorBody(message));
  }
  if (po.status === 'Draft') {
    const message = `PO ${po.poNumber} is a draft - it was not sent for approval`;
    throw new ConflictError(message, errorBody(message));
  }
  const note = String(remarks || '')
    .trim()
    .slice(0, MAX_REMARKS_LENGTH);
  po.status = status;
  po.directorRemarks = `${status.toUpperCase()} BY: ${actorName}${note ? ' - ' + note : ''}`;
  po.actionAt = new Date();
  await po.save();
  await mailCreatorAboutDecision(po.id, { decidedBy: actorName, note });
  return { success: true, status: po.status };
}

/** Sends the approval request (e-mail and WhatsApp) for a PO again. */
export async function resendApprovalRequest(poId, requestInfo) {
  const po = await PurchaseOrder.findByPk(poId, {
    include: [
      { model: POItem, as: 'items' },
      { model: Vendor, as: 'Vendor' },
    ],
  });
  if (!po) throw new NotFoundError('PO not found', { body: { success: false, message: 'PO not found' } });
  // an approved / rejected PO is final and a draft was never sent: there is nothing to ask the director again
  if (DECIDED_STATUSES.includes(po.status) || po.status === 'Draft') {
    const message = `PO ${po.poNumber} is ${po.status} - the approval request is not sent again`;
    throw new ConflictError(message, { body: { success: false, message } });
  }
  const { linkBase } = await approvalLinkContext(requestInfo);
  const items = po.items || [];
  const contacts = await resolveApprovalContacts(items);
  const mailNote = await sendApprovalMails({ po, vendor: po.Vendor, items, linkBase, kind: 'reminder', emails: contacts.emails });
  const whatsapp = await sendApprovalWhatsapp({ po, vendor: po.Vendor, items, backendUrl: linkBase, kind: 'reminder', phones: contacts.phones });
  return { success: true, message: 'PO ' + po.poNumber + ' resent: ' + mailNote + '; ' + whatsapp.note };
}

/**
 * PUT /api/po/:id - the PO changed before the director decided (same form as create). Its items are replaced, it goes
 * back to Pending Approval, its approval round goes up - so the links of every earlier e-mail / WhatsApp stop working -
 * and a new approval request is sent.
 */
export async function updatePurchaseOrder(poId, form, quoteFile, requestInfo) {
  const po = await PurchaseOrder.findByPk(poId);
  if (!po) throw new NotFoundError('PO not found', { body: { success: false, message: 'PO not found' } });
  if (!EDITABLE_STATUSES.includes(po.status)) {
    const message = `PO ${po.poNumber} is ${po.status} - it can no longer be changed`;
    throw new ConflictError(message, { body: { success: false, message } });
  }
  const { vendorId, justification, branch, category, priority, items } = form;
  const parsedItems = JSON.parse(items || '[]');
  if (!parsedItems.length) throw new BadRequestError('Add at least one item', { body: { success: false, message: 'Add at least one item' } });

  const savedItems = await sequelize.transaction(async (transaction) => {
    Object.assign(po, {
      VendorID: vendorId,
      justification,
      branch,
      category,
      priority,
      totalAmount: grandTotalOf(parsedItems),
      status: 'Pending Approval',
      submittedAt: new Date(),
      directorRemarks: null,
      actionAt: null,
      approvalRound: (po.approvalRound || 1) + 1,
      ...(quoteFile ? { quoteFilePath: quoteFileUrl(quoteFile) } : {}),
      ...(po.createdByEmail ? {} : await creatorOf(requestInfo.user)),
      ...(po.appUrl || !requestInfo.origin ? {} : { appUrl: requestInfo.origin }),
    });
    await po.save({ transaction });
    await POItem.destroy({ where: { PO_ID: po.id }, transaction });
    return createItems(po.id, parsedItems, transaction);
  });

  const vendor = await Vendor.findByPk(vendorId);
  const { linkBase } = await approvalLinkContext(requestInfo);
  const contacts = await resolveApprovalContacts(savedItems);
  const mailNote = await sendApprovalMails({ po, vendor, items: savedItems, linkBase, kind: 'updated', emails: contacts.emails });
  const whatsapp = await sendApprovalWhatsapp({ po, vendor, items: savedItems, backendUrl: linkBase, kind: 'updated', phones: contacts.phones });
  const message = 'PO ' + po.poNumber + ' modified and sent for approval again: ' + mailNote + '; ' + whatsapp.note;
  return { success: true, message };
}

/** Where an approval request goes (department-wise when poId is given, else global fallback). */
export async function approvalContact(poId) {
  if (poId) {
    const po = await PurchaseOrder.findByPk(poId, { include: [{ model: POItem, as: 'items' }] });
    if (po) {
      const { emails, phones } = await resolveApprovalContacts(po.items || []);
      return { email: emails.join(', '), phone: phones.join(', ') };
    }
  }
  return { email: await directorEmail(), phone: (await directorPhone()) || '' };
}

export { linkProblemPage as linkProblemPageOf } from './shared/approvalMessages.js';
