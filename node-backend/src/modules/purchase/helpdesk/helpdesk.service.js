// Help Desk: tickets for IT and administrative work. Every logged-in user raises tickets and follows his own;
// the resolvers of a category work on its tickets; the incharge (admin, or the Edit right of "Help Desk" in User
// Management) sees all of them, gives them to people and keeps the categories. The rules are in helpdeskRules.js.
import { Op } from 'sequelize';
import { sequelize } from '../../../config/database.js';
import { ForbiddenError, NotFoundError } from '../../../core/http/index.js';
import { Asset, HelpdeskCategory, HelpdeskEvent, HelpdeskFile, HelpdeskTicket, User } from '../../../models/index.js';
import { loadPerms } from '../../../middlewares/permissions.middleware.js';
import { activeUsers } from '../../../utils/common/alertAudience.js';
import { effective } from '../../../utils/common/moduleCatalog.js';
import { badRequest, errorBody, tagOf, text } from '../assets/assetCommon.js';
import { RIGHTS_KEY, mailIsOn, setMailOn, tellAbout } from './helpdeskNotify.js';
import {
  FIRST_CATEGORIES,
  LIVE_STATUSES,
  PRIORITIES,
  STATUSES,
  STATUS_TEXT,
  TYPES,
  actionsFor,
  ageDays,
  maySee,
  moveProblem,
  resolverIdsOf,
  summaryOf,
  ticketNoOf,
  whoIs,
} from './helpdeskRules.js';

const LIST_LIMIT = 500;
const SUBJECT_MAX = 200;
const ASSET_PICK_LIMIT = 20;

const forbidden = (message) => new ForbiddenError(message, errorBody(message));
const notFound = (message) => new NotFoundError(message, errorBody(message));
const nameOf = (user) => (user && (user.fullName || user.username)) || '';

// ---- the tables, made the first time the Help Desk is used; the first categories are put in once
let tablesReady = null;
async function makeTables() {
  for (const model of [HelpdeskCategory, HelpdeskTicket, HelpdeskEvent, HelpdeskFile]) await model.sync();
  if (!(await HelpdeskCategory.count())) {
    await HelpdeskCategory.bulkCreate(
      FIRST_CATEGORIES.map(([type, name], index) => ({ type, name, resolverIds: '[]', sortOrder: index + 1 })),
    );
  }
}
export function ready() {
  if (!tablesReady) {
    tablesReady = makeTables().catch((error) => {
      tablesReady = null;
      throw error;
    });
  }
  return tablesReady;
}

const allCategories = () =>
  HelpdeskCategory.findAll({
    order: [
      ['type', 'DESC'],
      ['sortOrder', 'ASC'],
      ['name', 'ASC'],
    ],
    raw: true,
  });

/** Who is asking: the login with his name, branch and mail from the user table, and what he is on the Help Desk. */
export async function actorOf(login) {
  await ready();
  const user = await User.findByPk(login && login.id, {
    attributes: ['id', 'username', 'fullName', 'email', 'role', 'department', 'branch'],
    raw: true,
  });
  if (!user) throw forbidden('Your login was not found - log in again');
  const perms = await loadPerms(user.id);
  const categories = await allCategories();
  const who = whoIs(
    { ...user, role: user.role || (login && login.role) },
    perms ? effective(perms, RIGHTS_KEY) : null,
    categories,
  );
  return {
    ...who,
    name: nameOf(user),
    email: user.email,
    department: user.department || '',
    branch: user.branch || '',
    categories,
  };
}

const categoryOut = (category, names) => {
  const resolverIds = resolverIdsOf(category.resolverIds);
  return {
    id: category.id,
    type: category.type,
    name: category.name,
    isActive: !!category.isActive,
    sortOrder: category.sortOrder,
    resolverIds,
    resolvers: resolverIds.map((id) => names.get(id)).filter(Boolean),
  };
};

async function userNames() {
  const users = await activeUsers();
  return new Map(users.map((user) => [Number(user.id), nameOf(user)]));
}

/** What the screen needs first: who the user is, the categories he can pick, and the settings. */
export async function me(login) {
  const actor = await actorOf(login);
  const names = await userNames();
  return {
    id: actor.id,
    name: actor.name,
    branch: actor.branch,
    incharge: actor.incharge,
    seesAll: actor.seesAll,
    onDesk: actor.onDesk,
    resolverOf: actor.resolverOf,
    categories: actor.categories
      .filter((category) => category.isActive || actor.incharge)
      .map((category) => categoryOut(category, names)),
    mailOn: await mailIsOn(),
  };
}

// ---- categories (the incharge keeps them)
export async function saveCategory(login, id, body = {}) {
  const actor = await actorOf(login);
  if (!actor.incharge) throw forbidden('Only the Help Desk incharge can change the categories');
  const type = text(body.type).toUpperCase();
  const name = text(body.name);
  if (!TYPES.includes(type)) throw badRequest('Choose IT or ADMIN');
  if (!name) throw badRequest('Enter the name of the category');
  const twin = actor.categories.find(
    (category) =>
      category.type === type &&
      category.name.toLowerCase() === name.toLowerCase() &&
      Number(category.id) !== Number(id),
  );
  if (twin) throw badRequest(`${name} is already a category of ${type}`);
  const known = await userNames();
  const resolverIds = resolverIdsOf(body.resolverIds).filter((userId) => known.has(userId));
  const values = {
    type,
    name: name.slice(0, 80),
    resolverIds: JSON.stringify(resolverIds),
    isActive: body.isActive !== false && String(body.isActive) !== 'false',
    sortOrder: parseInt(body.sortOrder, 10) || 0,
  };
  if (!id) return categoryOut((await HelpdeskCategory.create(values)).get({ plain: true }), known);
  const row = await HelpdeskCategory.findByPk(id);
  if (!row) throw notFound('Category not found');
  await row.update(values);
  return categoryOut(row.get({ plain: true }), known);
}

/** A category with tickets is only switched off (its tickets keep their name); an unused one is removed. */
export async function deleteCategory(login, id) {
  const actor = await actorOf(login);
  if (!actor.incharge) throw forbidden('Only the Help Desk incharge can change the categories');
  const row = await HelpdeskCategory.findByPk(id);
  if (!row) throw notFound('Category not found');
  if (await HelpdeskTicket.count({ where: { categoryId: row.id } })) {
    await row.update({ isActive: false });
    return { id: row.id, switchedOff: true };
  }
  await row.destroy();
  return { id: Number(id), deleted: true };
}

export async function saveSettings(login, body = {}) {
  const actor = await actorOf(login);
  if (!actor.incharge) throw forbidden('Only the Help Desk incharge can change the settings');
  return setMailOn(body.mailOn === true || String(body.mailOn) === 'true');
}

/** The active users, for "give it to" and for the resolvers of a category. */
export async function users(login) {
  const actor = await actorOf(login);
  if (!actor.onDesk) throw forbidden('Only the Help Desk team can see the user list');
  return (await activeUsers())
    .map((user) => ({ id: user.id, name: nameOf(user), department: user.department || '' }))
    .sort((one, other) => one.name.localeCompare(other.name));
}

/** Assets to put on a ticket: by tag, name, serial or the person it is with; without a search, the user's own. */
export async function assetsToPick(login, query = {}) {
  const actor = await actorOf(login);
  const typed = text(query.search);
  const like = (value) => ({ [Op.like]: `%${value}%` });
  const where = typed
    ? {
        [Op.or]: [
          { assetTag: like(typed) },
          { assetName: like(typed) },
          { serialNo: like(typed) },
          { assignedTo: like(typed) },
        ],
      }
    : { assignedTo: like(actor.name) };
  if (!typed && !actor.name) return [];
  const rows = await Asset.findAll({
    where: { ...where, status: { [Op.ne]: 'DISCARDED' } },
    attributes: ['id', 'assetTag', 'assetName', 'assignedTo', 'branch', 'category'],
    order: [['id', 'DESC']],
    limit: ASSET_PICK_LIMIT,
    raw: true,
  });
  return rows.map((asset) => ({
    id: asset.id,
    tag: asset.assetTag || tagOf(asset.id),
    name: asset.assetName,
    assignedTo: asset.assignedTo || '',
    branch: asset.branch || '',
    category: asset.category || '',
  }));
}

// ---- tickets
const ticketOut = (ticket, actor) => ({
  ...ticket,
  statusText: STATUS_TEXT[ticket.status] || ticket.status,
  ageDays: ageDays(ticket),
  isMine: Number(ticket.createdById) === actor.id,
});

/**
 * A list of tickets. scope: mine (raised by me), desk (given to me or of my categories; everything for the
 * incharge), all (the incharge and readers). status: LIVE (default), ACTIVE (live or resolved), ALL or one status.
 */
export async function listTickets(login, query = {}) {
  const actor = await actorOf(login);
  const scope = text(query.scope).toLowerCase() || 'mine';
  const where = {};
  if (scope === 'mine') where.createdById = actor.id;
  else if (scope === 'desk') {
    if (!actor.onDesk) throw forbidden('The Ticket Desk is for the Help Desk team');
    if (!actor.incharge)
      where[Op.or] = [{ assignedToId: actor.id }, { categoryId: actor.resolverOf.length ? actor.resolverOf : [0] }];
  } else if (!actor.seesAll) throw forbidden('You can see your own tickets only');
  const status = text(query.status).toUpperCase() || 'LIVE';
  if (status === 'LIVE') where.status = LIVE_STATUSES;
  // not yet closed: the live ones and those resolved that still wait for the owner's yes
  else if (status === 'ACTIVE') where.status = [...LIVE_STATUSES, 'RESOLVED'];
  else if (STATUSES.includes(status)) where.status = status;
  const type = text(query.type).toUpperCase();
  if (TYPES.includes(type)) where.type = type;
  const branch = text(query.branch);
  if (branch && branch.toUpperCase() !== 'ALL') where.branch = branch;
  if (text(query.categoryId)) where.categoryId = parseInt(query.categoryId, 10) || 0;
  const typed = text(query.search);
  if (typed) {
    const like = { [Op.like]: `%${typed}%` };
    where[Op.and] = [
      {
        [Op.or]: [
          { ticketNo: like },
          { subject: like },
          { createdByName: like },
          { assignedToName: like },
          { assetTag: like },
        ],
      },
    ];
  }
  const rows = await HelpdeskTicket.findAll({
    where,
    order: [
      ['lastActivityAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: LIST_LIMIT,
    raw: true,
  });
  return rows.map((ticket) => ticketOut(ticket, actor));
}

async function ticketFor(login, id) {
  const actor = await actorOf(login);
  const row = await HelpdeskTicket.findByPk(id);
  if (!row || !maySee(row.get({ plain: true }), actor)) throw notFound('Ticket not found');
  return { actor, row };
}

// a copy of the ticket as it is now: row.get() hands out the row's own values, which change with the next update
const asItWas = (row) => ({ ...row.get({ plain: true }) });

const resolversOf = (actor, ticket) =>
  resolverIdsOf(
    (actor.categories.find((category) => Number(category.id) === Number(ticket.categoryId)) || {}).resolverIds,
  );

/** One ticket with its record, its files, what the user may do on it and whom it can be given to. */
export async function getTicket(login, id) {
  const { actor, row } = await ticketFor(login, id);
  const ticket = row.get({ plain: true });
  const [events, files, names] = await Promise.all([
    HelpdeskEvent.findAll({ where: { ticketId: ticket.id }, order: [['id', 'ASC']], raw: true }),
    HelpdeskFile.findAll({ where: { ticketId: ticket.id }, order: [['id', 'ASC']], raw: true }),
    userNames(),
  ]);
  const actions = actionsFor(ticket, actor);
  // the incharge gives a ticket to anyone; a resolver passes it on inside the category's own team
  const assignableIds = actor.incharge ? [...names.keys()] : resolversOf(actor, ticket);
  const assignable = actions.assign
    ? assignableIds.filter((userId) => names.has(userId)).map((userId) => ({ id: userId, name: names.get(userId) }))
    : [];
  return { ...ticketOut(ticket, actor), events, files, actions, assignable };
}

const fileRows = (ticketId, files, actor) =>
  (files || [])
    .filter((file) => file && file.url)
    .map((file) => ({
      ticketId,
      name: text(file.name).slice(0, 200),
      url: file.url,
      byId: actor.id,
      byName: actor.name,
    }));

/** Raises a ticket. files: [{ name, url }] already saved on the server by the upload. */
export async function createTicket(app, login, body = {}, files = []) {
  const actor = await actorOf(login);
  const subject = text(body.subject);
  if (!subject) throw badRequest('Write in one line what the problem is');
  const category = actor.categories.find((one) => Number(one.id) === Number(body.categoryId) && one.isActive);
  if (!category) throw badRequest('Choose the category');
  const priority = PRIORITIES.includes(text(body.priority).toUpperCase())
    ? text(body.priority).toUpperCase()
    : 'NORMAL';
  let asset = null;
  if (text(body.assetId)) {
    asset = await Asset.findByPk(parseInt(body.assetId, 10) || 0, {
      attributes: ['id', 'assetTag', 'assetName'],
      raw: true,
    });
    if (!asset) throw badRequest('That asset was not found');
  }
  const now = new Date();
  const ticket = await sequelize.transaction(async (transaction) => {
    const row = await HelpdeskTicket.create(
      {
        type: category.type,
        categoryId: category.id,
        categoryName: category.name,
        priority,
        subject: subject.slice(0, SUBJECT_MAX),
        description: text(body.description),
        branch: text(body.branch) || actor.branch,
        department: actor.department,
        status: 'OPEN',
        createdById: actor.id,
        createdByName: actor.name,
        assetId: asset ? asset.id : null,
        assetTag: asset ? `${asset.assetTag || tagOf(asset.id)} - ${asset.assetName}`.slice(0, 150) : null,
        lastActivityAt: now,
      },
      { transaction },
    );
    await row.update({ ticketNo: ticketNoOf(row.id) }, { transaction });
    await HelpdeskEvent.create(
      {
        ticketId: row.id,
        kind: 'CREATED',
        text: 'Ticket raised',
        toStatus: 'OPEN',
        byId: actor.id,
        byName: actor.name,
      },
      { transaction },
    );
    const rows = fileRows(row.id, files, actor);
    if (rows.length) await HelpdeskFile.bulkCreate(rows, { transaction });
    return row.get({ plain: true });
  });
  await tellAbout(app, {
    kind: 'CREATED',
    ticket,
    actor,
    note: ticket.description,
    resolverIds: resolverIdsOf(category.resolverIds),
  });
  return getTicket(login, ticket.id);
}

/** A comment, with files or without; files alone are a comment too. */
export async function addComment(app, login, id, body = {}, files = []) {
  const { actor, row } = await ticketFor(login, id);
  const ticket = asItWas(row);
  if (!actionsFor(ticket, actor).comment)
    throw forbidden(
      ticket.status === 'CLOSED'
        ? 'The ticket is closed - open it again to write on it'
        : 'You can not write on this ticket',
    );
  const written = text(body.text);
  const rows = fileRows(ticket.id, files, actor);
  if (!written && !rows.length) throw badRequest('Write a comment or add a file');
  const note = written || `Added ${rows.length} file(s)`;
  await sequelize.transaction(async (transaction) => {
    await HelpdeskEvent.create(
      { ticketId: ticket.id, kind: 'COMMENT', text: note, byId: actor.id, byName: actor.name },
      { transaction },
    );
    if (rows.length) await HelpdeskFile.bulkCreate(rows, { transaction });
    await row.update({ lastActivityAt: new Date() }, { transaction });
  });
  await tellAbout(app, { kind: 'COMMENT', ticket, actor, note, resolverIds: resolversOf(actor, ticket) });
  return getTicket(login, ticket.id);
}

/** Moves the ticket to another status; the note says what was done, what it waits for or why it is opened again. */
export async function changeStatus(app, login, id, body = {}) {
  const { actor, row } = await ticketFor(login, id);
  const before = asItWas(row);
  const status = text(body.status).toUpperCase();
  const note = text(body.note);
  const problem = moveProblem(before, actor, status, note);
  if (problem) throw badRequest(problem);
  const now = new Date();
  const values = { status, lastActivityAt: now };
  if (status === 'RESOLVED') Object.assign(values, { resolution: note, resolvedAt: now });
  if (status === 'CLOSED') values.closedAt = now;
  if (status === 'OPEN')
    Object.assign(values, {
      resolvedAt: null,
      closedAt: null,
      resolution: null,
      reopenCount: (before.reopenCount || 0) + 1,
    });
  // the one who starts work on a ticket nobody holds is the one it is with
  const takesIt = !before.assignedToId && ['IN_PROGRESS', 'WAITING', 'RESOLVED'].includes(status);
  if (takesIt) Object.assign(values, { assignedToId: actor.id, assignedToName: actor.name });
  await sequelize.transaction(async (transaction) => {
    await row.update(values, { transaction });
    await HelpdeskEvent.create(
      {
        ticketId: before.id,
        kind: 'STATUS',
        text: note || null,
        fromStatus: before.status,
        toStatus: status,
        byId: actor.id,
        byName: actor.name,
      },
      { transaction },
    );
  });
  const ticket = row.get({ plain: true });
  await tellAbout(app, {
    kind: 'STATUS',
    ticket,
    actor,
    note,
    toStatus: status,
    resolverIds: resolversOf(actor, ticket),
  });
  return getTicket(login, ticket.id);
}

/** Gives the ticket to a user; without a user id the asker takes it himself. */
export async function assign(app, login, id, body = {}) {
  const { actor, row } = await ticketFor(login, id);
  const before = asItWas(row);
  const actions = actionsFor(before, actor);
  const targetId = parseInt(body.userId, 10) || actor.id;
  const toSelf = targetId === actor.id;
  if (toSelf ? !actions.take && Number(before.assignedToId) !== actor.id : !actions.assign)
    throw forbidden('You can not give this ticket to someone');
  if (Number(before.assignedToId) === targetId) throw badRequest('The ticket is already with that person');
  const names = await userNames();
  if (!names.has(targetId)) throw badRequest('That user was not found');
  if (!toSelf && !actor.incharge && !resolversOf(actor, before).includes(targetId))
    throw forbidden('You can pass the ticket only to a resolver of its category');
  const values = { assignedToId: targetId, assignedToName: names.get(targetId), lastActivityAt: new Date() };
  if (before.status === 'OPEN' && toSelf) values.status = 'IN_PROGRESS';
  await sequelize.transaction(async (transaction) => {
    await row.update(values, { transaction });
    await HelpdeskEvent.create(
      {
        ticketId: before.id,
        kind: 'ASSIGNED',
        text: toSelf ? 'Took the ticket' : `Given to ${values.assignedToName}`,
        fromStatus: before.status,
        toStatus: values.status || before.status,
        byId: actor.id,
        byName: actor.name,
      },
      { transaction },
    );
  });
  const ticket = row.get({ plain: true });
  await tellAbout(app, {
    kind: 'ASSIGNED',
    ticket,
    actor,
    note: text(body.note),
    resolverIds: resolversOf(actor, ticket),
  });
  return getTicket(login, ticket.id);
}

/** The desk puts a ticket in its right category or changes its priority; the record says what was changed. */
export async function changeTicket(app, login, id, body = {}) {
  const { actor, row } = await ticketFor(login, id);
  const before = asItWas(row);
  if (!actionsFor(before, actor).change) throw forbidden('You can not change this ticket');
  const values = {};
  const changes = [];
  const priority = text(body.priority).toUpperCase();
  if (PRIORITIES.includes(priority) && priority !== before.priority) {
    values.priority = priority;
    changes.push(`Priority ${before.priority} to ${priority}`);
  }
  if (text(body.categoryId) && Number(body.categoryId) !== Number(before.categoryId)) {
    const category = actor.categories.find((one) => Number(one.id) === Number(body.categoryId) && one.isActive);
    if (!category) throw badRequest('Choose the category');
    Object.assign(values, { categoryId: category.id, categoryName: category.name, type: category.type });
    changes.push(`Category ${before.categoryName || '-'} to ${category.name}`);
    // the new category has its own team: someone outside it lets the ticket go, and it waits for them as Open
    if (before.assignedToId && !resolverIdsOf(category.resolverIds).includes(Number(before.assignedToId))) {
      Object.assign(values, { assignedToId: null, assignedToName: null, status: 'OPEN' });
      changes.push(`released from ${before.assignedToName}`);
    }
  }
  if (!changes.length) return getTicket(login, before.id);
  await sequelize.transaction(async (transaction) => {
    await row.update({ ...values, lastActivityAt: new Date() }, { transaction });
    await HelpdeskEvent.create(
      { ticketId: before.id, kind: 'CHANGED', text: changes.join('; '), byId: actor.id, byName: actor.name },
      { transaction },
    );
  });
  // a ticket moved to another category has a new team: they hear of it as of a new ticket
  if (values.categoryId) {
    const ticket = asItWas(row);
    await tellAbout(app, {
      kind: 'MOVED',
      ticket,
      actor,
      note: changes.join('; '),
      resolverIds: resolversOf(actor, ticket),
    });
  }
  return getTicket(login, before.id);
}

/** The figures of the dashboard cards, for one branch or all. */
export async function summary(query = {}) {
  await ready();
  const branch = text(query.branch);
  const where = { status: [...LIVE_STATUSES, 'RESOLVED'] };
  if (branch && branch.toUpperCase() !== 'ALL') where.branch = branch;
  const rows = await HelpdeskTicket.findAll({
    where,
    attributes: ['id', 'status', 'priority', 'assignedToId', 'categoryName', 'createdAt'],
    raw: true,
  });
  return summaryOf(rows);
}
