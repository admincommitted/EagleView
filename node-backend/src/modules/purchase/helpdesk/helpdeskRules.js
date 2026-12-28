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
export function summaryOf(tickets, now = Date.now()) {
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
    toConfirm: tickets.filter((ticket) => ticket.status === 'RESOLVED').length,
    byCategory: [...byCategory].map(([name, count]) => ({ name, count })).sort((one, other) => other.count - one.count),
  };
}
