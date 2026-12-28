import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  autoCloseDaysOf,
  dueToClose,
  mayRemoveFile,
  actionsFor,
  ageDays,
  maySee,
  moveProblem,
  resolverIdsOf,
  summaryOf,
  ticketNoOf,
  toldAbout,
  whoIs,
} from '../src/modules/purchase/helpdesk/helpdeskRules.js';

const categories = [
  { id: 1, type: 'IT', name: 'Printer', resolverIds: '[5, 6]' },
  { id: 2, type: 'ADMIN', name: 'AC', resolverIds: [7] },
  { id: 3, type: 'IT', name: 'Email', resolverIds: 'not json' },
];
const staff = whoIs({ id: 10, username: 'ravi' }, null, categories);
const itMan = whoIs({ id: 5, fullName: 'IT Man' }, null, categories);
const adminMan = whoIs({ id: 7 }, null, categories);
const incharge = whoIs({ id: 20 }, { canView: true, canEdit: true }, categories);
const director = whoIs({ id: 30 }, { canView: true }, categories);
const admin = whoIs({ id: 1, role: 'Admin' }, null, categories);
const ticket = (changes = {}) => ({
  id: 9,
  categoryId: 1,
  status: 'OPEN',
  createdById: 10,
  assignedToId: null,
  priority: 'NORMAL',
  ...changes,
});

test('the ticket number comes from the id, and the resolver list survives bad data', () => {
  assert.equal(ticketNoOf(7), 'TKT-00007');
  assert.deepEqual(resolverIdsOf('[5, "6", 5, 0, "x"]'), [5, 6]);
  assert.deepEqual(resolverIdsOf('not json'), []);
  assert.deepEqual(resolverIdsOf(null), []);
});

test('who a user is: staff, resolver of his own categories, incharge by right or as admin, a reader', () => {
  assert.deepEqual([staff.incharge, staff.seesAll, staff.onDesk, staff.name], [false, false, false, 'ravi']);
  assert.deepEqual([itMan.resolverOf, itMan.onDesk, itMan.incharge], [[1], true, false]);
  assert.deepEqual([incharge.incharge, incharge.seesAll], [true, true]);
  assert.deepEqual([director.incharge, director.seesAll, director.onDesk], [false, true, false]);
  assert.equal(admin.incharge, true);
});

test('a ticket is seen by the one who raised it, its resolvers, the incharge and a reader - not by other staff', () => {
  const other = whoIs({ id: 11 }, null, categories);
  assert.equal(maySee(ticket(), staff), true);
  assert.equal(maySee(ticket(), itMan), true);
  assert.equal(maySee(ticket(), adminMan), false); // AC man, printer ticket
  assert.equal(maySee(ticket({ assignedToId: 7 }), adminMan), true); // unless it was given to him
  assert.equal(maySee(ticket(), director), true);
  assert.equal(maySee(ticket(), other), false);
});

test('the buttons: the desk works the ticket, the owner confirms or opens it again, a reader only reads', () => {
  assert.deepEqual(actionsFor(ticket(), itMan).moves, ['IN_PROGRESS', 'WAITING', 'RESOLVED']);
  assert.equal(actionsFor(ticket(), itMan).take, true);
  assert.equal(actionsFor(ticket({ assignedToId: 5 }), itMan).take, false);
  // the owner of a live ticket can only take it back
  assert.deepEqual(actionsFor(ticket(), staff), {
    comment: true,
    take: false,
    assign: false,
    change: false,
    moves: ['CLOSED'],
  });
  assert.deepEqual(actionsFor(ticket({ status: 'RESOLVED' }), staff).moves, ['CLOSED', 'OPEN']);
  assert.deepEqual(actionsFor(ticket({ status: 'RESOLVED' }), itMan).moves, []);
  assert.deepEqual(actionsFor(ticket({ status: 'CLOSED' }), staff), {
    comment: false,
    take: false,
    assign: false,
    change: false,
    moves: ['OPEN'],
  });
  assert.deepEqual(actionsFor(ticket(), director), {
    comment: false,
    take: false,
    assign: false,
    change: false,
    moves: [],
  });
  assert.deepEqual(actionsFor(ticket({ status: 'RESOLVED' }), incharge).moves, ['CLOSED', 'OPEN']);
});

test('a status change says why it is refused', () => {
  assert.equal(moveProblem(ticket(), itMan, 'RESOLVED', ''), 'Write what was done to resolve it');
  assert.equal(moveProblem(ticket(), itMan, 'RESOLVED', 'Toner changed'), '');
  assert.equal(moveProblem(ticket(), itMan, 'WAITING', ' '), 'Write what the ticket is waiting for');
  assert.equal(moveProblem(ticket(), itMan, 'IN_PROGRESS', ''), '');
  assert.equal(moveProblem(ticket(), staff, 'RESOLVED', 'done'), 'You can not set this ticket to Resolved');
  assert.equal(moveProblem(ticket({ status: 'RESOLVED' }), staff, 'OPEN', ''), 'Write why the ticket is opened again');
  assert.equal(moveProblem(ticket({ status: 'RESOLVED' }), staff, 'CLOSED', ''), '');
  assert.equal(moveProblem(ticket(), itMan, 'OPEN', ''), 'The ticket is already Open');
  assert.equal(moveProblem(ticket(), itMan, 'DONE', ''), 'Unknown status');
});

test('who is told: never the one who did it, the desk for the owner and the owner for the desk', () => {
  const base = { ticket: ticket(), resolverIds: [5, 6], inchargeIds: [1, 20] };
  assert.deepEqual(toldAbout({ ...base, kind: 'CREATED', actorId: 10 }), [5, 6]);
  // a resolver who raises a ticket in his own category is not told about it
  assert.deepEqual(toldAbout({ ...base, kind: 'CREATED', actorId: 5, ticket: ticket({ createdById: 5 }) }), [6]);
  // a category nobody looks after: the incharges hear of it
  assert.deepEqual(toldAbout({ ...base, kind: 'CREATED', actorId: 10, resolverIds: [] }), [1, 20]);
  assert.deepEqual(toldAbout({ ...base, kind: 'ASSIGNED', actorId: 20, ticket: ticket({ assignedToId: 6 }) }), [6, 10]);
  assert.deepEqual(toldAbout({ ...base, kind: 'STATUS', actorId: 5 }), [10]);
  assert.deepEqual(toldAbout({ ...base, kind: 'COMMENT', actorId: 10 }), [5, 6]);
  assert.deepEqual(toldAbout({ ...base, kind: 'COMMENT', actorId: 10, ticket: ticket({ assignedToId: 6 }) }), [6]);
  // moved to another category: its resolvers, or the person who already holds it
  assert.deepEqual(toldAbout({ ...base, kind: 'MOVED', actorId: 20, resolverIds: [7] }), [7]);
  assert.deepEqual(
    toldAbout({ ...base, kind: 'MOVED', actorId: 20, resolverIds: [7], ticket: ticket({ assignedToId: 6 }) }),
    [6],
  );
});

test('a resolved ticket closes by itself after the set days; 0 means never', () => {
  const now = new Date('2026-12-28T10:00:00Z').getTime();
  const resolved = ticket({ status: 'RESOLVED', resolvedAt: '2026-12-25T09:00:00Z' });
  assert.deepEqual(
    [
      autoCloseDaysOf(undefined),
      autoCloseDaysOf(''),
      autoCloseDaysOf('5'),
      autoCloseDaysOf(0),
      autoCloseDaysOf('x'),
      autoCloseDaysOf(99),
    ],
    [3, 3, 5, 0, 3, 3],
  );
  assert.equal(dueToClose(resolved, 3, now), true);
  assert.equal(dueToClose(resolved, 4, now), false);
  assert.equal(dueToClose(resolved, 0, now), false);
  assert.equal(dueToClose(ticket({ status: 'OPEN', resolvedAt: '2026-12-01T09:00:00Z' }), 3, now), false);
  // the owner is the one told, also when nobody (the system) did it
  assert.deepEqual(toldAbout({ kind: 'AUTOCLOSED', ticket: resolved, actorId: null, resolverIds: [5, 6] }), [10]);
});

test('a file is taken off by the one who added it or by the incharge, never from a closed ticket', () => {
  const file = { id: 1, byId: 10 };
  assert.equal(mayRemoveFile(file, ticket(), staff), true);
  assert.equal(mayRemoveFile(file, ticket(), itMan), false);
  assert.equal(mayRemoveFile(file, ticket(), incharge), true);
  assert.equal(mayRemoveFile(file, ticket({ status: 'CLOSED' }), incharge), false);
});

test('the dashboard figures count the live tickets, the old ones and those waiting for the owner', () => {
  const now = new Date('2026-12-28T10:00:00Z').getTime();
  const list = [
    ticket({ createdAt: '2026-12-28T05:00:00Z', categoryName: 'Printer', priority: 'URGENT' }),
    ticket({ createdAt: '2026-12-25T05:00:00Z', categoryName: 'Printer', status: 'WAITING', assignedToId: 5 }),
    ticket({ createdAt: '2026-12-20T05:00:00Z', categoryName: 'AC', status: 'RESOLVED' }),
    ticket({ createdAt: '2026-12-20T05:00:00Z', categoryName: 'AC', status: 'CLOSED' }),
  ];
  assert.equal(ageDays(list[1], now), 3);
  assert.deepEqual(summaryOf(list, now), {
    open: 2,
    unassigned: 1,
    urgent: 1,
    waiting: 1,
    old: 1,
    toConfirm: 1,
    byCategory: [{ name: 'Printer', count: 2 }],
  });
});
