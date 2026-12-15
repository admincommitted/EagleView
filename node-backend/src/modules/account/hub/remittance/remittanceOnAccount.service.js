import { createVoucher, heldBillRefusal } from '../../voucher/voucher.service.js';
import { pendingBills } from '../../voucher/voucherReports.service.js';
import { modifyVoucher } from '../voucher-changes/voucherChanges.service.js';
import { runSql, selectRows } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { ensureVoucherEntryTable } from '../shared/hubTables.service.js';
import { loadGroupTree } from '../shared/groupTree.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { listOf } from '../ledgers/ledgerAccountRules.js';
import {
  REMITTANCE_DIRECTIONS,
  cleanRemittanceHeader,
  cleanRemittanceLine,
  lineGainLossOf,
  remittancePostingOf,
  remittanceProblem,
} from './remittanceOnAccountRules.js';

// Remittance (On Account), as on iCAFFE: a foreign-currency receipt (Inward) or payment (Outward), set against the
// party's foreign-currency invoices or left on account. It is a Receipt or a Payment posted through the same service
// every other screen uses; its boxes and invoice lines are kept beside it in AccVoucherEntry (screen 'remonaccount').
// What an invoice is in foreign currency is read from the books: the party's line of the invoice carries its
// currency, rate and FC amount.

export const REMITTANCE_SCREEN = 'remonaccount';
const OUTWARD = 'Outward';
// the number of a remittance whose branch has no number series
const NUMBER_PREFIX = 'RM';
const LIST_LIMIT = 500;
const READ_LIMIT = 2000;
const INR = 'INR';

const baseTypeOf = (direction) => (direction === OUTWARD ? 'Payment' : 'Receipt');
const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const like = (words) => '%' + words + '%';
const placeholders = (values) => values.map(() => '?').join(',');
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
export async function bookKindOf(ledgerId) {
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

/**
 * The party's open invoices that are in a foreign currency, each with its own currency, rate and what is still open
 * in FC. On Modify the remittance's own set-off counts as open again (`ownVoucherId`).
 */
export async function foreignBillsOf(partyLedgerId, direction, ownVoucherId) {
  if (!partyLedgerId) return [];
  const type = direction === OUTWARD ? 'payable' : 'receivable';
  const open = (await pendingBills({ ledgerId: partyLedgerId, type })).bills || [];
  const own = ownVoucherId
    ? await selectRows(
        'SELECT a.againstVoucherId voucherId, a.amount, b.voucherNumber billNo, b.refNo, b.date, b.jobNo FROM VoucherAllocations a JOIN Vouchers b ON b.id = a.againstVoucherId WHERE a.voucherId = ? AND a.ledgerId = ?',
        [ownVoucherId, partyLedgerId],
      )
    : [];
  // a bill this remittance settled in full is no longer among the open ones: it is added back with what it settled
  const pendingById = new Map(open.map((bill) => [Number(bill.voucherId), { ...bill }]));
  for (const row of own) {
    const bill = pendingById.get(Number(row.voucherId)) || { ...row, pending: 0 };
    pendingById.set(Number(row.voucherId), { ...bill, pending: round2(Number(bill.pending) + Number(row.amount)) });
  }
  const ids = [...pendingById.keys()];
  if (!ids.length) return [];
  const partyLines = await selectRows(
    `SELECT voucherId, amount, currency, roe, amountFcy FROM VoucherDetails WHERE ledgerId = ? AND voucherId IN (${placeholders(ids)})`,
    [partyLedgerId, ...ids],
  );
  const bills = [];
  for (const [voucherId, bill] of pendingById) {
    const line = partyLines.find(
      (row) => Number(row.voucherId) === voucherId && row.currency && row.currency !== INR && Number(row.amountFcy) > 0,
    );
    if (!line) continue;
    const billInr = Number(line.amount);
    const billFc = Number(line.amountFcy);
    bills.push({
      voucherId,
      billNo: bill.billNo || bill.refNo || '',
      billDate: String(bill.date || '').slice(0, 10),
      docketNo: bill.jobNo || '',
      currency: String(line.currency).toUpperCase(),
      billRate: Number(line.roe) || round2(billInr / billFc),
      billFc: round2(billFc),
      billInr: round2(billInr),
      openInr: round2(bill.pending),
      openFc: round2((billFc * Number(bill.pending)) / billInr),
    });
  }
  return bills.sort((first, second) =>
    first.billDate < second.billDate ? -1 : first.billDate > second.billDate ? 1 : 0,
  );
}

/** The foreign-currency invoices of a party still open, for the Bill No box, and what it owes in all. */
export async function remittanceBills(query) {
  const direction = REMITTANCE_DIRECTIONS.includes(query.direction) ? query.direction : REMITTANCE_DIRECTIONS[0];
  const bills = await foreignBillsOf(Number(query.ledgerId) || 0, direction, Number(query.exceptId) || 0);
  const inCurrency = bills.filter((bill) => !query.currency || bill.currency === String(query.currency).toUpperCase());
  return {
    bills,
    partyFc: round2(inCurrency.reduce((sum, bill) => sum + bill.openFc, 0)),
    partyInr: round2(inCurrency.reduce((sum, bill) => sum + bill.openInr, 0)),
  };
}

/** The remittance as the screen sends it: its invoice lines read again from the books, checked, with its posting. */
async function prepared(body, ownVoucherId) {
  const sent = body || {};
  const header = cleanRemittanceHeader(sent.header || {});
  const bills = await foreignBillsOf(header.partyLedgerId, header.direction, ownVoucherId);
  const lines = (Array.isArray(sent.lines) ? sent.lines : []).map((line) => {
    const bill = bills.find((entry) => entry.voucherId === Number(line.voucherId));
    if (!bill) {
      throw badRequest(
        'Bill ' + (line.billNo || '') + ' is not an open foreign-currency bill of this party - pick it from the list',
      );
    }
    // what the bill is comes from the books; what is settled from the screen
    return cleanRemittanceLine({
      ...bill,
      tdsFc: line.tdsFc,
      paidFc: line.paidFc,
      docketNo: line.docketNo || bill.docketNo,
    });
  });
  const bankKind = await bookKindOf(header.bankLedgerId);
  const problem = remittanceProblem(header, lines, { today: localToday(), bankKind });
  if (problem) throw badRequest(problem);
  return { header, lines, posting: remittancePostingOf(header, lines) };
}

// the boxes of the remittance, written in the transaction that posts it
async function writeEntryRow(transaction, voucherId, remittance, userName) {
  const { header } = remittance;
  const stamp = nowIso();
  const boxes = [
    header.bankLedgerId,
    header.chqNo,
    header.chqDate || null,
    header.currency,
    header.exRate,
    JSON.stringify({ header, lines: remittance.lines }),
  ];
  const existing = await selectRows('SELECT id FROM AccVoucherEntry WHERE voucherId = ?', [voucherId], transaction);
  if (existing.length) {
    await runSql(
      'UPDATE AccVoucherEntry SET screen = ?, bookLedgerId = ?, chqNo = ?, chqDate = ?, currency = ?, exRate = ?, entries = ?, modifiedBy = ?, updatedAt = ? WHERE voucherId = ?',
      [REMITTANCE_SCREEN, ...boxes, userName || null, stamp, voucherId],
      transaction,
    );
    return;
  }
  await runSql(
    'INSERT INTO AccVoucherEntry (voucherId, screen, bookLedgerId, chqNo, chqDate, currency, exRate, entries, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    [voucherId, REMITTANCE_SCREEN, ...boxes, userName || null, stamp, stamp],
    transaction,
  );
}

const voucherBodyOf = (remittance) => ({
  date: remittance.header.date,
  narration: remittance.header.narration,
  refNo: remittance.posting.refNo,
  jobNo: remittance.posting.jobNo,
  branchCode: remittance.header.branchCode,
  details: remittance.posting.details,
  allocations: remittance.posting.allocations,
});

/** Preview Voucher: what Save would post, with the names of the accounts; nothing is saved. */
export async function previewRemittance(body) {
  const remittance = await prepared(body, Number(body && body.voucherId) || 0);
  const ids = [...new Set(remittance.posting.details.map((line) => line.ledgerId))];
  const names = await selectRows(`SELECT id, name FROM AccountLedgers WHERE id IN (${placeholders(ids)})`, ids);
  const nameOf = (id) => (names.find((ledger) => Number(ledger.id) === Number(id)) || {}).name || '';
  return {
    lines: remittance.posting.details.map((line) => ({ ...line, ledgerName: nameOf(line.ledgerId) })),
    totals: remittance.posting.totals,
  };
}

/** Save: the remittance is checked, posted and numbered. Answers its id. */
export async function createRemittance(body, user) {
  await ensureVoucherEntryTable();
  const remittance = await prepared(body, 0);
  const voucherBody = {
    ...voucherBodyOf(remittance),
    voucherTypeId: await voucherTypeIdOf(baseTypeOf(remittance.header.direction)),
    voucherNumber: '',
    ownBranch: remittance.header.branchCode,
    division: remittance.header.division,
  };
  // a bill whose payment is on hold is not paid from here either
  const onHold = remittance.header.direction === OUTWARD ? await heldBillRefusal(voucherBody) : null;
  if (onHold) throw badRequest(onHold);
  try {
    const saved = await createVoucher(voucherBody, user, async (posted, transaction) => {
      if (!String(posted.voucherNumber || '').trim()) {
        const number = NUMBER_PREFIX + '/' + posted.id;
        await runSql('UPDATE Vouchers SET voucherNumber = ? WHERE id = ?', [number, posted.id], transaction);
      }
      await writeEntryRow(transaction, posted.id, remittance, user.name);
    });
    return { id: saved.data.id };
  } catch (error) {
    throw asRefusal(error);
  }
}

async function storedRemittance(voucherId) {
  const voucher = (
    await selectRows(
      'SELECT v.*, t.name typeName, t.baseType FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId WHERE v.id = ?',
      [voucherId],
    )
  )[0];
  if (!voucher) throw notFound('Voucher not found');
  const row = (await selectRows('SELECT * FROM AccVoucherEntry WHERE voucherId = ?', [voucher.id]))[0];
  const typed = row && row.screen === REMITTANCE_SCREEN ? listOf(row.entries, null) : null;
  if (!typed || !typed.header) {
    throw badRequest(
      'Voucher ' + voucher.voucherNumber + ' was not made in Remittance (On Account) - open it from its own screen',
    );
  }
  return { voucher, row, typed };
}

/** Modify: checked and posted again in place (it goes back for approval); branch, number and direction stay. */
export async function modifyRemittance(voucherId, body, userName) {
  await ensureVoucherEntryTable();
  const { voucher: before, typed } = await storedRemittance(voucherId);
  const header = { ...((body && body.header) || {}) };
  if (before.branchCode) header.branchCode = before.branchCode;
  if (before.division) header.division = before.division;
  const remittance = await prepared({ ...body, header }, Number(voucherId));
  if (remittance.header.direction !== typed.header.direction) {
    throw badRequest(
      'This remittance was saved as ' + typed.header.direction + ' - Inward / Outward cannot be changed',
    );
  }
  const changes = { ...voucherBodyOf(remittance), jobNo: remittance.posting.jobNo || '' };
  await modifyVoucher(Number(voucherId), changes, userName, (transaction) =>
    writeEntryRow(transaction, Number(voucherId), remittance, userName),
  );
}

/** A saved remittance as the screen shows it; what is open on its invoices counts its own set-off as open. */
export async function getRemittance(voucherId) {
  await ensureVoucherEntryTable();
  const { voucher, row, typed } = await storedRemittance(voucherId);
  const header = { ...typed.header, branchCode: voucher.branchCode, division: voucher.division };
  const bills = await foreignBillsOf(header.partyLedgerId, header.direction, voucher.id);
  const lines = (typed.lines || []).map((line) => {
    const bill = bills.find((entry) => entry.voucherId === Number(line.voucherId));
    const current = bill ? { ...line, openFc: bill.openFc } : line;
    return { ...current, gainLoss: lineGainLossOf(header, current) };
  });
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
    header,
    lines,
    enteredBy: row.enteredBy,
    modifiedBy: row.modifiedBy,
  };
}

/** The remittances for the search on top of the screen, latest first, at most 500. */
export async function searchRemittances(query) {
  await ensureVoucherEntryTable();
  const filter = query || {};
  const where = ['e.screen = ?'];
  const values = [REMITTANCE_SCREEN];
  const add = (condition, ...added) => {
    where.push(condition);
    values.push(...added);
  };
  if (filter.from) add('v.date >= ?', filter.from);
  if (filter.to) add('v.date <= ?', filter.to);
  if (filter.vno) add('v.voucherNumber LIKE ?', like(filter.vno));
  if (filter.branch) add('v.branchCode = ?', String(filter.branch).toUpperCase());
  if (Number(filter.ledgerId)) {
    add(
      'EXISTS (SELECT 1 FROM VoucherDetails d1 WHERE d1.voucherId = v.id AND d1.ledgerId = ?)',
      Number(filter.ledgerId),
    );
  }
  if (Number(filter.amount) > 0) add('abs(v.totalAmount - ?) < 0.01', Number(filter.amount));
  const rows = await selectRows(
    `SELECT TOP ${READ_LIMIT} v.id, v.voucherNumber, v.date, v.narration, v.status, v.totalAmount, e.chqNo, e.currency, e.exRate, e.entries
        FROM AccVoucherEntry e JOIN Vouchers v ON v.id = e.voucherId
        WHERE ${where.join(' AND ')} ORDER BY v.date DESC, v.id DESC`,
    values,
  );
  const billNo = String(filter.billNo || '')
    .trim()
    .toLowerCase();
  const parties = new Map();
  const found = [];
  for (const row of rows) {
    const typed = listOf(row.entries, null) || {};
    const header = typed.header || {};
    const lines = typed.lines || [];
    if (REMITTANCE_DIRECTIONS.includes(filter.direction) && header.direction !== filter.direction) continue;
    if (billNo && !lines.some((line) => String(line.billNo).toLowerCase().includes(billNo))) continue;
    if (!parties.has(header.partyLedgerId)) {
      const ledger = (await selectRows('SELECT name FROM AccountLedgers WHERE id = ?', [header.partyLedgerId || 0]))[0];
      parties.set(header.partyLedgerId, ledger ? ledger.name : '');
    }
    found.push({
      id: row.id,
      voucherNumber: row.voucherNumber,
      date: row.date,
      direction: header.direction || '',
      partyName: parties.get(header.partyLedgerId),
      currency: row.currency || header.currency || '',
      exRate: row.exRate,
      remAmountFc: header.remAmountFc,
      amount: row.totalAmount,
      chqNo: row.chqNo || '',
      bills: lines.map((line) => line.billNo).join(', '),
      status: row.status || 'Pending',
      narration: row.narration,
    });
    if (found.length >= LIST_LIMIT) break;
  }
  return found;
}
