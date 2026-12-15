import { createVoucher } from '../../voucher/voucher.service.js';
import { modifyVoucher } from '../voucher-changes/voucherChanges.service.js';
import { runSql, selectRows } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { ensureVoucherEntryTable } from '../shared/hubTables.service.js';
import { loadGroupTree } from '../shared/groupTree.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { listOf } from '../ledgers/ledgerAccountRules.js';
import {
  EXPENSE_MODES,
  JOURNAL_MODE,
  cleanExpenseHeader,
  cleanExpenseLine,
  expensePostingOf,
  expenseVoucherProblem,
} from './expenseListRules.js';

// Expense List (as on iCAFFE): the expenses of jobs paid in cash, by bank or through a journal, charge by charge. The
// voucher is a Payment (Cash / Bank) or a Journal posted through the same service every other screen uses; its boxes
// and lines as they were typed are kept beside it in AccVoucherEntry (screen 'expense').

export const EXPENSE_SCREEN = 'expense';
// the number of a voucher whose branch has no number series
const NUMBER_PREFIX = 'EL';
const LIST_LIMIT = 500;
// read before the filters the database cannot apply (Category, Docket No) are applied
const READ_LIMIT = 2000;
const CHQ_NO_COLUMN_LENGTH = 25;

const baseTypeOf = (mode) => (mode === JOURNAL_MODE ? 'Journal' : 'Payment');
const like = (words) => '%' + words + '%';
// the day on the server's own clock: "not after today" is asked of the office's day
const localToday = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join(
    '-',
  );
};
const asRefusal = (error) => (error.statusCode || error.status ? error : badRequest(error.message));

async function voucherTypeIdOf(baseType) {
  const type = (await selectRows('SELECT TOP 1 id FROM VoucherTypes WHERE baseType = ? ORDER BY id', [baseType]))[0];
  if (!type) throw badRequest('Voucher type "' + baseType + '" is missing - add it in Masters first');
  return type.id;
}

/** What the picked book is: 'cash' (under Cash-in-Hand), 'bank' (under Bank Accounts / Bank OD) or 'other'. */
async function bookKindOf(ledgerId) {
  if (!ledgerId) return 'other';
  const ledger = (await selectRows('SELECT groupId FROM AccountLedgers WHERE id = ?', [ledgerId]))[0];
  if (!ledger) return 'other';
  const { groups, descendants } = await loadGroupTree();
  const under = (pattern) =>
    descendants(groups.filter((group) => pattern.test(String(group.name).trim())).map((group) => group.id)).has(
      ledger.groupId,
    );
  if (under(/^cash([- ]in[- ]hand)?$/i)) return 'cash';
  return under(/^bank\b/i) ? 'bank' : 'other';
}

/** The voucher as the screen sends it: checked, with what it posts. */
async function prepared(body) {
  const sent = body || {};
  const header = cleanExpenseHeader(sent.header || {});
  const lines = (Array.isArray(sent.lines) ? sent.lines : []).map(cleanExpenseLine);
  const bookKind = await bookKindOf(header.bookLedgerId);
  const problem = expenseVoucherProblem(header, lines, { today: localToday(), bookKind });
  if (problem) throw badRequest(problem);
  return { header, lines, posting: expensePostingOf(header, lines) };
}

// the boxes of the voucher, written in the transaction that posts it
async function writeEntryRow(transaction, voucherId, voucher, userName) {
  const { header } = voucher;
  const stamp = nowIso();
  const typed = JSON.stringify({ header, lines: voucher.lines });
  const boxes = [
    header.bookLedgerId,
    header.costCentreId,
    header.chqKind || null,
    header.chqNo.slice(0, CHQ_NO_COLUMN_LENGTH) || null,
    header.chqDate || null,
    header.payTo || null,
    typed,
  ];
  const existing = await selectRows('SELECT id FROM AccVoucherEntry WHERE voucherId = ?', [voucherId], transaction);
  if (existing.length) {
    await runSql(
      'UPDATE AccVoucherEntry SET screen = ?, bookLedgerId = ?, costCentreId = ?, payBy = ?, chqNo = ?, chqDate = ?, payTo = ?, entries = ?, modifiedBy = ?, updatedAt = ? WHERE voucherId = ?',
      [EXPENSE_SCREEN, ...boxes, userName || null, stamp, voucherId],
      transaction,
    );
    return;
  }
  await runSql(
    'INSERT INTO AccVoucherEntry (voucherId, screen, bookLedgerId, costCentreId, payBy, chqNo, chqDate, payTo, entries, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    [voucherId, EXPENSE_SCREEN, ...boxes, userName || null, stamp, stamp],
    transaction,
  );
}

const voucherBodyOf = (voucher) => ({
  date: voucher.header.date,
  narration: voucher.header.narration,
  refNo: voucher.posting.refNo,
  jobNo: voucher.posting.jobNo,
  branchCode: voucher.header.branchCode,
  details: voucher.posting.details,
  allocations: [],
});

/** Save: the voucher is checked, posted and numbered. Answers its id. */
export async function createExpenseVoucher(body, user) {
  await ensureVoucherEntryTable();
  const voucher = await prepared(body);
  const voucherBody = {
    ...voucherBodyOf(voucher),
    voucherTypeId: await voucherTypeIdOf(baseTypeOf(voucher.header.mode)),
    voucherNumber: '',
    ownBranch: voucher.header.branchCode,
    division: voucher.header.division,
  };
  try {
    const saved = await createVoucher(voucherBody, user, async (posted, transaction) => {
      if (!String(posted.voucherNumber || '').trim()) {
        const number = NUMBER_PREFIX + '/' + posted.id;
        await runSql('UPDATE Vouchers SET voucherNumber = ? WHERE id = ?', [number, posted.id], transaction);
      }
      await writeEntryRow(transaction, posted.id, voucher, user.name);
    });
    return { id: saved.data.id };
  } catch (error) {
    throw asRefusal(error);
  }
}

async function storedVoucher(voucherId) {
  const voucher = (
    await selectRows(
      'SELECT v.*, t.name typeName, t.baseType FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId WHERE v.id = ?',
      [voucherId],
    )
  )[0];
  if (!voucher) throw notFound('Voucher not found');
  const row = (await selectRows('SELECT * FROM AccVoucherEntry WHERE voucherId = ?', [voucher.id]))[0];
  const typed = row && row.screen === EXPENSE_SCREEN ? listOf(row.entries, null) : null;
  if (!typed || !typed.header) {
    throw badRequest(
      'Voucher ' + voucher.voucherNumber + ' was not made in Expense List - open it from its own screen',
    );
  }
  return { voucher, row, typed };
}

/** Modify: checked and posted again in place (it goes back for approval); branch and number stay as they are. */
export async function modifyExpenseVoucher(voucherId, body, userName) {
  await ensureVoucherEntryTable();
  const { voucher: before, typed } = await storedVoucher(voucherId);
  const header = { ...((body && body.header) || {}) };
  if (before.branchCode) header.branchCode = before.branchCode;
  if (before.division) header.division = before.division;
  const voucher = await prepared({ ...body, header });
  // a Journal and a payment are different kinds of voucher, each with its own number
  if (baseTypeOf(voucher.header.mode) !== baseTypeOf(typed.header.mode)) {
    throw badRequest(
      typed.header.mode === JOURNAL_MODE
        ? 'This voucher was saved as a Journal - it cannot be changed to Cash or Bank'
        : 'This voucher was saved as a payment - it cannot be changed to Journal',
    );
  }
  const changes = { ...voucherBodyOf(voucher), refNo: voucher.posting.refNo || '', jobNo: voucher.posting.jobNo || '' };
  delete changes.allocations;
  await modifyVoucher(Number(voucherId), changes, userName, (transaction) =>
    writeEntryRow(transaction, Number(voucherId), voucher, userName),
  );
}

/** A saved Expense List voucher as the screen shows it. */
export async function getExpenseVoucher(voucherId) {
  await ensureVoucherEntryTable();
  const { voucher, row, typed } = await storedVoucher(voucherId);
  return {
    voucher: {
      id: voucher.id,
      voucherNumber: voucher.voucherNumber,
      date: voucher.date,
      status: voucher.status || 'Pending',
      totalAmount: voucher.totalAmount,
      typeName: voucher.typeName,
      createdByName: voucher.createdByName,
      createdAt: voucher.createdAt,
      updatedAt: voucher.updatedAt,
      rejectionReason: voucher.rejectionReason,
    },
    header: { ...typed.header, branchCode: voucher.branchCode, division: voucher.division },
    lines: typed.lines || [],
    enteredBy: row.enteredBy,
    modifiedBy: row.modifiedBy,
  };
}

/** The Expense List vouchers for the search strip, latest first, at most 500. */
export async function searchExpenseVouchers(query) {
  await ensureVoucherEntryTable();
  const filter = query || {};
  const where = ['e.screen = ?'];
  const values = [EXPENSE_SCREEN];
  const add = (condition, ...added) => {
    where.push(condition);
    values.push(...added);
  };
  if (filter.from) add('v.date >= ?', filter.from);
  if (filter.to) add('v.date <= ?', filter.to);
  if (filter.chqNo) add('e.chqNo LIKE ?', like(filter.chqNo));
  if (filter.vno) add('v.voucherNumber LIKE ?', like(filter.vno));
  if (filter.status === 'Pending') add("coalesce(v.status, 'Pending') NOT IN ('Approved', 'Rejected', 'Returned')");
  else if (filter.status) add('v.status = ?', filter.status);
  if (filter.userName) add('coalesce(e.enteredBy, v.createdByName) LIKE ?', like(filter.userName));
  if (Number(filter.ledgerId)) {
    add(
      'EXISTS (SELECT 1 FROM VoucherDetails d1 WHERE d1.voucherId = v.id AND d1.ledgerId = ?)',
      Number(filter.ledgerId),
    );
  }
  if (Number(filter.costCentreId)) {
    add(
      'EXISTS (SELECT 1 FROM VoucherDetails d2 WHERE d2.voucherId = v.id AND d2.costCentreId = ?)',
      Number(filter.costCentreId),
    );
  }
  const rows = await selectRows(
    `SELECT TOP ${READ_LIMIT} v.id, v.voucherNumber, v.date, v.narration, v.status, e.chqNo, e.chqDate, e.payTo, e.entries, e.enteredBy, b.name bookName
        FROM AccVoucherEntry e JOIN Vouchers v ON v.id = e.voucherId LEFT JOIN AccountLedgers b ON b.id = e.bookLedgerId
        WHERE ${where.join(' AND ')} ORDER BY v.date DESC, v.id DESC`,
    values,
  );
  const docket = String(filter.docketNo || '')
    .trim()
    .toLowerCase();
  const found = [];
  for (const row of rows) {
    const typed = listOf(row.entries, null) || {};
    const header = typed.header || {};
    const lines = typed.lines || [];
    if (EXPENSE_MODES.includes(filter.mode) && header.mode !== filter.mode) continue;
    if (filter.category && !lines.some((line) => line.category === filter.category)) continue;
    if (docket && !lines.some((line) => String(line.docketNo).toLowerCase().includes(docket))) continue;
    const total = lines.reduce((sum, line) => sum + Number(line.amount || 0), 0);
    found.push({
      id: row.id,
      voucherNumber: row.voucherNumber,
      date: row.date,
      mode: header.mode || '',
      bookName: row.bookName || '',
      chqNo: row.chqNo || '',
      chqDate: row.chqDate || '',
      dockets: [...new Set(lines.map((line) => line.docketNo))].join(', '),
      total: Math.round(total * 100) / 100,
      tds: Number(header.tdsAmount) || 0,
      payTo: row.payTo || '',
      status: row.status || 'Pending',
      narration: row.narration,
      enteredBy: row.enteredBy || '',
    });
    if (found.length >= LIST_LIMIT) break;
  }
  return found;
}
