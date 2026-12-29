import { sequelize, DataTypes } from '../config/database.js';

// Help Desk: tickets the staff raise for IT work (computer, printer, internet, mail ...) and for administrative
// work (AC, furniture, stationery, vehicle ...), who looks after each kind of ticket, and everything that happened
// on a ticket afterwards.

// A kind of ticket and the users who resolve it. resolverIds is a JSON list of user ids.
const HelpdeskCategory = sequelize.define('HelpdeskCategory', {
  type: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'IT' }, // IT | ADMIN
  name: { type: DataTypes.STRING(80), allowNull: false },
  resolverIds: { type: DataTypes.TEXT, allowNull: true },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
});

// One ticket. ticketNo (TKT-00001) is made from the row's own id, so two people saving at once never share one.
// The names are kept beside the ids: a ticket still reads right after a user or a category is renamed or removed.
const HelpdeskTicket = sequelize.define(
  'HelpdeskTicket',
  {
    ticketNo: { type: DataTypes.STRING(20), allowNull: true },
    type: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'IT' },
    categoryId: { type: DataTypes.INTEGER, allowNull: true },
    categoryName: { type: DataTypes.STRING(80), allowNull: true },
    priority: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'NORMAL' }, // LOW | NORMAL | URGENT
    subject: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    branch: { type: DataTypes.STRING(100), allowNull: true },
    department: { type: DataTypes.STRING(100), allowNull: true },
    status: { type: DataTypes.STRING(15), allowNull: false, defaultValue: 'OPEN' },
    createdById: { type: DataTypes.INTEGER, allowNull: false },
    createdByName: { type: DataTypes.STRING(120), allowNull: true },
    assignedToId: { type: DataTypes.INTEGER, allowNull: true },
    assignedToName: { type: DataTypes.STRING(120), allowNull: true },
    assetId: { type: DataTypes.INTEGER, allowNull: true },
    assetTag: { type: DataTypes.STRING(150), allowNull: true },
    resolution: { type: DataTypes.TEXT, allowNull: true },
    resolvedAt: { type: DataTypes.DATE, allowNull: true },
    closedAt: { type: DataTypes.DATE, allowNull: true },
    reopenCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lastActivityAt: { type: DataTypes.DATE, allowNull: true },
  },
  { indexes: [{ fields: ['status'] }, { fields: ['createdById'] }, { fields: ['assignedToId'] }] },
);

// What happened on a ticket, oldest first: raised, a comment, a status change, given to someone, a file added.
// Nothing here is ever changed or deleted - it is the ticket's record.
const HelpdeskEvent = sequelize.define(
  'HelpdeskEvent',
  {
    ticketId: { type: DataTypes.INTEGER, allowNull: false },
    kind: { type: DataTypes.STRING(12), allowNull: false }, // CREATED | COMMENT | STATUS | ASSIGNED | CHANGED
    text: { type: DataTypes.TEXT, allowNull: true },
    fromStatus: { type: DataTypes.STRING(15), allowNull: true },
    toStatus: { type: DataTypes.STRING(15), allowNull: true },
    byId: { type: DataTypes.INTEGER, allowNull: true },
    byName: { type: DataTypes.STRING(120), allowNull: true },
  },
  { indexes: [{ fields: ['ticketId'] }] },
);

// A photo, screenshot or PDF put on a ticket.
const HelpdeskFile = sequelize.define(
  'HelpdeskFile',
  {
    ticketId: { type: DataTypes.INTEGER, allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: true },
    url: { type: DataTypes.STRING(300), allowNull: false },
    byId: { type: DataTypes.INTEGER, allowNull: true },
    byName: { type: DataTypes.STRING(120), allowNull: true },
  },
  { indexes: [{ fields: ['ticketId'] }] },
);

// A purchase order raised because of a ticket (a part, a new machine). One ticket can have several.
const HelpdeskPurchase = sequelize.define(
  'HelpdeskPurchase',
  {
    ticketId: { type: DataTypes.INTEGER, allowNull: false },
    poId: { type: DataTypes.INTEGER, allowNull: false },
    poNumber: { type: DataTypes.STRING(60), allowNull: true },
    byId: { type: DataTypes.INTEGER, allowNull: true },
    byName: { type: DataTypes.STRING(120), allowNull: true },
  },
  { indexes: [{ unique: true, fields: ['ticketId', 'poId'] }] },
);

export { HelpdeskCategory, HelpdeskTicket, HelpdeskEvent, HelpdeskFile, HelpdeskPurchase };
