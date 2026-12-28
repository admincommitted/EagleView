import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ageText,
  cardsOf,
  categoryOptions,
  isImage,
  lateText,
  moveLabel,
  noteNeededFor,
  poFormForTicket,
} from '../../frontend/src/pages/HelpDeskParts/helpdeskText.js';

test('the buttons of a ticket say what they mean for the ticket as it is', () => {
  assert.equal(moveLabel({ status: 'RESOLVED' }, 'CLOSED'), 'Yes, it is done - Close');
  assert.equal(moveLabel({ status: 'OPEN' }, 'CLOSED'), 'Close (not needed)');
  assert.equal(moveLabel({ status: 'RESOLVED' }, 'OPEN'), 'Not done - Open again');
  assert.equal(moveLabel({ status: 'CLOSED' }, 'OPEN'), 'Open again');
  assert.equal(noteNeededFor({ status: 'OPEN' }, 'RESOLVED'), 'Write what was done to resolve it');
  assert.equal(noteNeededFor({ status: 'OPEN' }, 'IN_PROGRESS'), '');
  assert.equal(noteNeededFor({ status: 'RESOLVED' }, 'CLOSED'), '');
});

test('the cards count the live tickets only, and the waiting time reads in days', () => {
  const rows = [
    { status: 'OPEN', priority: 'URGENT', assignedToId: null, ageDays: 0, overdueHours: 5 },
    { status: 'WAITING', priority: 'NORMAL', assignedToId: 4, ageDays: 3 },
    { status: 'RESOLVED', priority: 'URGENT', assignedToId: 4, ageDays: 9 },
  ];
  assert.deepEqual(cardsOf(rows), { open: 2, unassigned: 1, urgent: 1, old: 1, late: 1 });
  assert.deepEqual([lateText(1), lateText(47), lateText(49)], ['1 hour', '47 hours', '2 days']);
  assert.deepEqual([ageText(0), ageText(1), ageText(5)], ['today', '1 day', '5 days']);
});

test('a category switched off is offered only to the ticket that still has it; a photo is told from a PDF', () => {
  const categories = [
    { id: 1, type: 'IT', name: 'Printer', isActive: true },
    { id: 2, type: 'IT', name: 'Fax', isActive: false },
    { id: 3, type: 'ADMIN', name: 'AC', isActive: true },
  ];
  assert.deepEqual(categoryOptions(categories, 'IT'), [{ value: '1', label: 'Printer' }]);
  assert.deepEqual(
    categoryOptions(categories, 'IT', 2).map((option) => option.label),
    ['Printer', 'Fax'],
  );
  assert.equal(categoryOptions(categories, '').length, 2);
  assert.deepEqual([isImage('/uploads/helpdesk/a.JPG'), isImage('/uploads/helpdesk/a.pdf')], [true, false]);
});

test('a PO opened from a ticket starts with the ticket: branch, a fitting category and priority, remarks naming it', () => {
  const ticket = {
    ticketNo: 'TKT-00004',
    type: 'IT',
    priority: 'URGENT',
    branch: 'DELHI',
    subject: 'PRINTER NOT PRINTING',
    assetTag: 'AST-00907 - HP LASERJET 1020',
  };
  assert.deepEqual(poFormForTicket(ticket), {
    branch: 'DELHI',
    category: 'IT Assets',
    priority: 'Urgent',
    justification: 'FOR HELP DESK TICKET TKT-00004: PRINTER NOT PRINTING - ASSET AST-00907 - HP LASERJET 1020',
  });
  const admin = poFormForTicket({ ticketNo: 'TKT-00009', type: 'ADMIN', priority: 'LOW', subject: 'CHAIR BROKEN' });
  assert.deepEqual(
    [admin.category, admin.priority, admin.branch, admin.justification],
    ['General Admin', 'Normal', '', 'FOR HELP DESK TICKET TKT-00009: CHAIR BROKEN'],
  );
  assert.equal(poFormForTicket({ ticketNo: 'T', subject: 'X'.repeat(900) }).justification.length, 500);
});
