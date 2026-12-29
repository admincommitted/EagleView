// The rules of the Help Desk, kept apart from the database so they can be checked on their own: who may see a
// ticket, who may do what on it, which status may follow which, and who is told when something happens.

export const TYPES = ['IT', 'ADMIN'];
export const PRIORITIES = ['LOW', 'NORMAL', 'URGENT'];
export const STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED'];
export const STATUS_TEXT = {
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  WAITING: 'Waiting',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};
// a ticket still to be worked on
export const LIVE_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING'];
// a ticket older than this and still live shows as "old" on the dashboard
export const OLD_AFTER_DAYS = 2;

// the categories a new installation starts with; the incharge changes the list on the screen
export const FIRST_CATEGORIES = [
  ['IT', 'Computer / Laptop'],
  ['IT', 'Printer / Scanner'],
  ['IT', 'Internet / Network'],
  ['IT', 'Email'],
  ['IT', 'Software (EagleView, iCaffe, Tally)'],
  ['IT', 'CCTV / Biometric'],
  ['IT', 'Other IT'],
  ['ADMIN', 'AC / Electrical'],
  ['ADMIN', 'Furniture'],
  ['ADMIN', 'Stationery'],
  ['ADMIN', 'Housekeeping'],
  ['ADMIN', 'Vehicle'],
  ['ADMIN', 'Other Admin'],
];

// a resolved ticket nobody answers is closed by itself after this many days, unless the incharge sets another number
export const AUTO_CLOSE_DEFAULT_DAYS = 3;
const AUTO_CLOSE_MAX_DAYS = 60;

/** The days after which a resolved ticket closes by itself: a whole number from 0 (never) to 60; 3 when not set. */
export function autoCloseDaysOf(value) {
  if (value == null || String(value).trim() === '') return AUTO_CLOSE_DEFAULT_DAYS;
  const days = Number(value);
  return Number.isInteger(days) && days >= 0 && days <= AUTO_CLOSE_MAX_DAYS ? days : AUTO_CLOSE_DEFAULT_DAYS;
}

/** True for a resolved ticket whose owner has not answered for `days` days (0 = it never closes by itself). */
export function dueToClose(ticket, days, now = Date.now()) {
  if (!days || ticket.status !== 'RESOLVED' || !ticket.resolvedAt) return false;
  const resolved = new Date(ticket.resolvedAt).getTime();
  return Number.isFinite(resolved) && now - resolved >= days * 86400000;
}

// ---- the time a ticket may take, by priority (the incharge changes the hours; 0 = no alert for that priority)
export const SLA_DEFAULT_HOURS = { URGENT: 4, NORMAL: 24, LOW: 72 };
const SLA_MAX_HOURS = 720;
// a ticket that waits for a part or a vendor is not late for it: only these count
const TIMED_STATUSES = ['OPEN', 'IN_PROGRESS'];

/** The hours of each priority from what is saved (a JSON text or an object); a wrong or missing one is the default. */
export function slaHoursOf(value) {
  let saved = value;
  if (typeof value === 'string') {
    try {
      saved = JSON.parse(value || '{}');
    } catch {
      saved = {};
    }
  }
  const hoursOf = (priority) => {
    const typed = saved && saved[priority];
    if (typed == null || String(typed).trim() === '') return SLA_DEFAULT_HOURS[priority];
    const hours = Number(typed);
    return Number.isInteger(hours) && hours >= 0 && hours <= SLA_MAX_HOURS ? hours : SLA_DEFAULT_HOURS[priority];
  };
  return { URGENT: hoursOf('URGENT'), NORMAL: hoursOf('NORMAL'), LOW: hoursOf('LOW') };
}

/**
 * How many whole hours an Open / In Progress ticket is past the time of its priority, counted from when it was
 * raised (clock hours, nights and Sundays included); 0 when it is in time, waits, is done, or has no limit.
 */
export function overdueHours(ticket, slaHours, now = Date.now()) {
  const limit = Number((slaHours || {})[ticket.priority]) || 0;
  if (!limit || !TIMED_STATUSES.includes(ticket.status)) return 0;
  const raised = new Date(ticket.createdAt).getTime();
  if (!Number.isFinite(raised)) return 0;
  return Math.max(0, Math.floor((now - raised) / 3600000) - limit);
}

/** "3 hours" below two days, "4 days" from there on. */
export const hoursText = (hours) =>
  hours >= 48 ? `${Math.floor(hours / 24)} days` : `${hours} hour${hours === 1 ? '' : 's'}`;

/** A file can be taken off a ticket that is not closed, by the one who put it there or by the incharge. */
export const mayRemoveFile = (file, ticket, who) =>
  ticket.status !== 'CLOSED' && (who.incharge || (file.byId != null && Number(file.byId) === Number(who.id)));

export const ticketNoOf = (id) => 'TKT-' + String(id).padStart(5, '0');

const sameId = (one, other) => one != null && other != null && Number(one) === Number(other);

/** The user ids kept on a category (a JSON list, or already a list): whole numbers above 0, each once. */
export function resolverIdsOf(value) {
  let list = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value || '[]');
    } catch {
      list = [];
    }
  }
  return [...new Set((Array.isArray(list) ? list : []).map((id) => parseInt(id, 10)).filter((id) => id > 0))];
}

/**
 * What a user is on the Help Desk.
 *   incharge : an admin, or a user given the Edit right of "Help Desk" in User Management - sees every ticket,
 *              gives tickets to people and keeps the categories;
 *   seesAll  : the View right of "Help Desk" - reads every ticket (a director, say) without working on them;
 *   resolver : named on at least one category - works on the tickets of those categories.
 * A user with no rights saved at all (made before User Management had rights) is NOT an incharge by that alone.
 */
export function whoIs(user, helpDeskRight, categories) {
  const id = Number(user && user.id);
  const isAdmin =
    String((user && user.role) || '')
      .trim()
      .toLowerCase() === 'admin';
  const right = helpDeskRight || {};
  const resolverOf = (categories || [])
    .filter((category) => resolverIdsOf(category.resolverIds).includes(id))
    .map((category) => Number(category.id));
  const incharge = isAdmin || !!right.canEdit;
  return {
    id,
    name: (user && (user.fullName || user.name || user.username)) || '',
    incharge,
    seesAll: incharge || !!right.canView,
    resolverOf,
    onDesk: incharge || resolverOf.length > 0,
  };
}

export const isOwner = (ticket, who) => sameId(ticket.createdById, who.id);
/** Works on this ticket: the incharge, the person it is given to, or a resolver of its category. */
export const worksOn = (ticket, who) =>
  who.incharge || sameId(ticket.assignedToId, who.id) || who.resolverOf.includes(Number(ticket.categoryId));
export const maySee = (ticket, who) => who.seesAll || isOwner(ticket, who) || worksOn(ticket, who);
/**
 * Sees the contact card of whoever raised the ticket (seat, mobile, mail): the people who work on it and those who
 * read every ticket. A user who only follows his own ticket is shown no one's details.
 */
export const seesContact = (ticket, who) => who.seesAll || worksOn(ticket, who);

// ---- the assets a user holds
const nameWords = (value) =>
  String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

/**
 * True when the name typed on an asset ("given to", typed by hand in Asset & Stock) is this user: every word of the
 * user's name is in it, in any order and whatever the capitals or dots ("KUMAR, RAVI" and "Mr. Ravi Kumar" are
 * Ravi Kumar). A shorter name on the asset ("RAVI") is not taken: it could be another Ravi.
 */
export function isHeldBy(assignedTo, userName) {
  const wanted = nameWords(userName);
  const typed = new Set(nameWords(assignedTo));
  return wanted.length > 0 && wanted.every((word) => typed.has(word));
}

// ---- purchase orders on a ticket
// who.canRaisePo / who.canSeePo come from User Management ("Purchase Order Master": Create / View); left out, they
// count as given (an admin, or a user from before rights were saved)
const overTheDesk = (who) => who.incharge || who.seesAll;

/**
 * Makes a purchase order from a ticket: someone who is over the Help Desk (the incharge, or a reader of every
 * ticket such as the purchase officer) AND has the right to make purchase orders. Never by being the one who
 * raised the ticket, and never by being a resolver alone.
 */
export const mayRaisePo = (who) => overTheDesk(who) && who.canRaisePo !== false;

/** Sees the purchase order itself (number, amount, status). Everyone else only sees how far the request has come. */
export const seesPoDetails = (who) => overTheDesk(who) && who.canSeePo !== false;

export const PURCHASE_STAGES = ['REQUESTED', 'ORDERED', 'RECEIVED', 'NOT_APPROVED', 'CANCELLED'];
// what a user who does not see the purchase order reads on his ticket
export const PURCHASE_STAGE_TEXT = {
  REQUESTED: 'Purchase request raised - waiting for approval',
  ORDERED: 'Purchase approved - the order is placed with the vendor',
  RECEIVED: 'The item has been received from the vendor',
  NOT_APPROVED: 'The purchase request was not approved',
  CANCELLED: 'The purchase request was cancelled',
};

/**
 * How far a purchase has come, from the status of its purchase order (null when the PO is gone) and how many of
 * its items have come in.
 */
export function purchaseStage(orderStatus, { items = 0, received = 0 } = {}) {
  if (!orderStatus) return 'CANCELLED';
  if (orderStatus === 'Rejected') return 'NOT_APPROVED';
  if (orderStatus !== 'Approved') return 'REQUESTED'; // Draft, Pending Approval, Hold
  return items > 0 && received >= items ? 'RECEIVED' : 'ORDERED';
}

/**
 * What this user may do on this ticket now, for the buttons of the screen and checked again on the server:
 * comment, take (give it to oneself), assign (give it to someone else), the statuses the ticket may move to,
 * and change (priority / category).
 */
export function actionsFor(ticket, who) {
  const owner = isOwner(ticket, who);
  const desk = worksOn(ticket, who);
  const live = LIVE_STATUSES.includes(ticket.status);
  const moves = [];
  if (desk && live) {
    ['IN_PROGRESS', 'WAITING', 'RESOLVED'].forEach((status) => {
      if (status !== ticket.status) moves.push(status);
    });
  }
  // the person who raised it says whether it is really done: close it, or open it again
  if (ticket.status === 'RESOLVED' && (owner || who.incharge)) moves.push('CLOSED', 'OPEN');
  // not needed any more: the owner takes his own ticket back before anyone resolved it
  if (live && (owner || who.incharge) && !moves.includes('CLOSED')) moves.push('CLOSED');
  if (ticket.status === 'CLOSED' && (owner || who.incharge)) moves.push('OPEN');
  return {
    comment: (owner || desk) && ticket.status !== 'CLOSED',
    take: desk && live && !sameId(ticket.assignedToId, who.id),
    assign: live && (who.incharge || desk),
    change: desk && live,
    // something has to be bought for it: see mayRaisePo. The one who raised the ticket and the resolvers ask for it
    // on the ticket (a comment, or Waiting with what is needed)
    purchase: live && mayRaisePo(who),
    moves,
  };
}

/** Why this status change is refused, or '' when it may be made. `note` is what the user wrote with it. */
export function moveProblem(ticket, who, status, note) {
  if (!STATUSES.includes(status)) return 'Unknown status';
  if (status === ticket.status) return `The ticket is already ${STATUS_TEXT[status]}`;
  if (!actionsFor(ticket, who).moves.includes(status)) return `You can not set this ticket to ${STATUS_TEXT[status]}`;
  const written = String(note || '').trim();
  if (status === 'RESOLVED' && !written) return 'Write what was done to resolve it';
  if (status === 'WAITING' && !written) return 'Write what the ticket is waiting for';
  const reopening = status === 'OPEN' && ['RESOLVED', 'CLOSED'].includes(ticket.status);
  if (reopening && !written) return 'Write why the ticket is opened again';
  return '';
}

/**
 * Who is told about something that happened, as user ids (never the person who did it):
 *   raised            -> the resolvers of the category (the incharges when it has none);
 *   moved to another category -> the person it is with, else the resolvers of the new category;
 *   past its time     -> the person it is with (else the resolvers) and the incharges;
 *   given to someone  -> that person, and the one who raised it;
 *   the desk wrote, changed the status or resolved it -> the one who raised it;
 *   the owner wrote, closed it or opened it again     -> the person it is given to, else the resolvers.
 */
export function toldAbout({ kind, ticket, actorId, resolverIds = [], inchargeIds = [] }) {
  const desk = ticket.assignedToId ? [ticket.assignedToId] : resolverIds.length ? resolverIds : inchargeIds;
  const byOwner = sameId(actorId, ticket.createdById);
  let told;
  if (kind === 'CREATED') told = resolverIds.length ? resolverIds : inchargeIds;
  else if (kind === 'MOVED') told = desk;
  // late: the one who holds it and, above him, the incharges
  else if (kind === 'OVERDUE') told = [...desk, ...inchargeIds];
  // a purchase was asked for: the one who raised the ticket, and the one who is waiting for the part
  else if (kind === 'PURCHASE') told = [ticket.createdById, ticket.assignedToId];
  else if (kind === 'ASSIGNED') told = [ticket.assignedToId, ticket.createdById];
  else told = byOwner ? desk : [ticket.createdById];
  return [...new Set(told.map(Number).filter((id) => id > 0 && !sameId(id, actorId)))];
}

/** Whole days a live ticket has been waiting, counted from the day it was raised. */
export function ageDays(ticket, now = Date.now()) {
  const raised = new Date(ticket.createdAt).getTime();
  return Number.isFinite(raised) ? Math.max(0, Math.floor((now - raised) / 86400000)) : 0;
}

/** The figures of the dashboard cards from a list of tickets. */
export function summaryOf(tickets, now = Date.now(), slaHours = null) {
  const live = tickets.filter((ticket) => LIVE_STATUSES.includes(ticket.status));
  const byCategory = new Map();
  live.forEach((ticket) => {
    const name = ticket.categoryName || 'No category';
    byCategory.set(name, (byCategory.get(name) || 0) + 1);
  });
  return {
    open: live.length,
    unassigned: live.filter((ticket) => !ticket.assignedToId).length,
    urgent: live.filter((ticket) => ticket.priority === 'URGENT').length,
    waiting: live.filter((ticket) => ticket.status === 'WAITING').length,
    old: live.filter((ticket) => ageDays(ticket, now) >= OLD_AFTER_DAYS).length,
    overdue: live.filter((ticket) => overdueHours(ticket, slaHours, now) > 0).length,
    toConfirm: tickets.filter((ticket) => ticket.status === 'RESOLVED').length,
    byCategory: [...byCategory].map(([name, count]) => ({ name, count })).sort((one, other) => other.count - one.count),
  };
}
