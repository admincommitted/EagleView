import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXCEL_HEADER, dayAndTime, excelLine } from '../../frontend/src/pages/HelpDeskParts/helpdeskText.js';

test('a ticket becomes one line of the Excel sheet, a cell for every heading', () => {
  const resolved = {
    ticketNo: 'TKT-00004',
    type: 'IT',
    categoryName: 'Printer',
    priority: 'URGENT',
    subject: 'PRINTER',
    status: 'RESOLVED',
    ageDays: 4,
    resolution: 'TONER CHANGED',
    reopenCount: 1,
  };
  const line = excelLine(resolved, 0);
  assert.equal(line.length, EXCEL_HEADER.length);
  assert.deepEqual(
    [line[0], line[1], line[5], line[8], line[14], line[15], line[18]],
    [1, 'TKT-00004', 'Urgent', 'Resolved', '', 'TONER CHANGED', 1],
  );
  // a ticket still open shows how long it has waited, and has no dates of its end
  const open = excelLine({ ticketNo: 'TKT-00005', status: 'OPEN', priority: 'LOW', ageDays: 2 }, 1);
  assert.deepEqual([open[0], open[14], open[16], open[17]], [2, 2, '', '']);
  assert.equal(dayAndTime(''), '');
  assert.match(dayAndTime('2026-12-28T09:40:00Z'), /^\d{2}\/\d{2}\/2026 /);
});
