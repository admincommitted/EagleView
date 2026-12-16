import { addColumnIfMissing } from '../../../../utils/db/sqlServer.js';
import { createVoucher, heldBillRefusal } from '../../voucher/voucher.service.js';
import { modifyVoucher } from '../voucher-changes/voucherChanges.service.js';
import { runSql, selectRows, selectRowsOrEmpty } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { ensureVoucherEntryTable } from '../shared/hubTables.service.js';
import { ensureLedgerColumns } from '../shared/ledgerColumns.service.js';
import { loadGroupTree } from '../shared/groupTree.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { listOf } from '../ledgers/ledgerAccountRules.js';
import { listTdsSchedule } from '../tds-schedule/tdsSchedule.service.js';
import { reversalOf } from './chequeReversal.service.js';
import {
  CASH_SCREENS,
  cashEntriesFromLines,
  cashPostingOf,
  cashVoucherProblem,
  cleanCashEntry,
  cleanCashHeader,
  shortOf,
  tdsRateFor,
} from './cashVoucherRules.js';
import {
  cleanJournalHeader,
  cleanJournalLine,
  journalLinesFromOld,
  journalPostingOf,
  journalVoucherProblem,
} from './journalVoucherRules.js';

// The Receipt, Payment and Journal Voucher screens (as on iCAFFE). A voucher is posted through the same service every
// other screen uses; what the screen itself knows about it - its boxes and the lines as they were typed - is kept
// beside it in AccVoucherEntry, one row per voucher, so the Vouchers table is not changed.

const JOURNAL = 'journal';
const SCREEN_NAMES = [...Object.keys(CASH_SCREENS), JOURNAL];
// vouchers of these kinds that are not typed on these screens: where each is opened and changed instead
const OTHER_SCREENS = {
  expense: 'was made in Expense List - open it from that screen',
  remonaccount: 'was made in Remittance (On Account) - open it from that screen',
  remclub: 'was posted from Remittance (Clubbing & Posting) - open it from that screen',
  csr: 'was posted from CSR Posting - open it from that screen',
  reversal: 'is a cheque reversal - open the voucher it reverses and use Cheque reversal there',
};
// the number of a voucher whose branch has no number series
const NUMBER_PREFIX = { receipt: 'RV', payment: 'PV', journal: 'JV' };
const SHORT_EXCESS_LEDGER = 'Short & Excess A/c';
const LIST_LIMIT = 500;
const ENTRY_COLUMNS = [
  'bookLedgerId',
  'costCentreId',
  'referenceNo',
  'payBy',
  'chqNo',
  'chqDate',
  'invoiceAmount',
  'bankName',
  'shipperName',
  'payTo',
  'bankGstin',
  'verifiedBy',
  'verifiedDate',
  'currency',
  'exRate',
  'printOption',
];

const screenOf = (name) => {
  if (!SCREEN_NAMES.includes(name)) throw notFound('No such voucher screen');
  return name;
};
const baseTypeOf = (screen) => (screen === JOURNAL ? 'Journal' : CASH_SCREENS[screen].base);
// the vouchers a screen lists and opens: a Contra of the earlier screen is Dr / Cr lines, so the Journal screen has it
const shownTypesOf = (screen) => (screen === JOURNAL ? ['Journal', 'Contra'] : [baseTypeOf(screen)]);
const like = (words) => '%' + words + '%';
const placeholders = (values) => values.map(() => '?').join(',');
// the day on the server's own clock: "not after today" is asked of the office's day, not of the day in London
const localToday = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join(
    '-',
  );
};

async function voucherTypeIdOf(baseType) {
  const type = (await selectRows('SELECT TOP 1 id FROM VoucherTypes WHERE baseType = ? ORDER BY id', [baseType]))[0];
  if (!type) throw badRequest('Voucher type "' + baseType + '" is missing - add it in Masters first');
  return type.id;
}

async function ledgerNames(ledgerIds) {
  const ids = [...new Set(ledgerIds.map(Number).filter(Boolean))];
  if (!ids.length) return new Map();
  const ledgers = await selectRows(`SELECT id, name FROM AccountLedgers WHERE id IN (${placeholders(ids)})`, ids);
  return new Map(ledgers.map((ledger) => [Number(ledger.id), ledger.name]));
}

/** A cash book (a ledger under Cash-in-Hand) asks for no cheque details. */
async function isCashBook(ledgerId) {
  if (!ledgerId) return false;
  const ledger = (await selectRows('SELECT groupId FROM AccountLedgers WHERE id = ?', [ledgerId]))[0];
  if (!ledger) return false;
  const { groups, descendants } = await loadGroupTree();
  const cashGroups = groups.filter((group) => /^cash([- ]in[- ]hand)?$/i.test(String(group.name).trim()));
  return descendants(cashGroups.map((group) => group.id)).has(ledger.groupId);
}

// the account a short amount of a bill is written off to; made under Indirect Expenses the first time it is needed
async function shortExcessLedgerId() {
  const find = async () =>
    (await selectRows('SELECT id FROM AccountLedgers WHERE lower(name) = lower(?)', [SHORT_EXCESS_LEDGER]))[0];
  const existing = await find();
  if (existing) return existing.id;
  const { groups } = await loadGroupTree();
  const group =
    groups.find((entry) => String(entry.name).trim().toLowerCase() === 'indirect expenses') ||
    groups.find((entry) => entry.nature === 'Expenses');
  if (!group) throw badRequest('Account group "Indirect Expenses" not found - a short amount has no account to go to');
  const stamp = nowIso();
  await runSql(
    'INSERT INTO AccountLedgers (name, groupId, openingBalance, balanceType, createdAt, updatedAt) VALUES (?,?,0,?,?,?)',
    [SHORT_EXCESS_LEDGER, group.id, 'Dr', stamp, stamp],
  );
  return (await find()).id;
}

/** The voucher of a Receipt / Payment as the screen sends it: checked, with what it posts. */
async function preparedCash(screen, body) {
  const header = cleanCashHeader(screen, body.header || {});
  const entries = (Array.isArray(body.entries) ? body.entries : []).map((entry) => cleanCashEntry(screen, entry));
  const bookIsCash = await isCashBook(header.bookLedgerId);
  const problem = cashVoucherProblem(screen, header, entries, { today: localToday(), bookIsCash });
  if (problem) throw badRequest(problem);
  const names = await ledgerNames(entries.map((entry) => entry.ledgerId));
  const hasShort = entries.some((entry) => entry.bills.some((bill) => shortOf(bill) > 0));
  const posting = cashPostingOf(screen, header, entries, {
    nameOf: (ledgerId) => names.get(Number(ledgerId)) || '',
    shortLedgerId: hasShort ? await shortExcessLedgerId() : null,
  });
  return { header, entries, posting, refNo: header.chqNo || header.referenceNo || null };
}

function preparedJournal(body) {
  const header = cleanJournalHeader(body.header || {});
  const entries = (Array.isArray(body.entries) ? body.entries : []).map(cleanJournalLine);
  const problem = journalVoucherProblem(header, entries);
  if (problem) throw badRequest(problem);
  const refNo = entries.map((line) => line.referenceNo).find(Boolean) || null;
  return { header, entries, posting: journalPostingOf(header, entries), refNo };
}

const prepared = (screen, body) =>
  screen === JOURNAL ? preparedJournal(body || {}) : preparedCash(screen, body || {});

// the screen's own boxes of a voucher, written in the transaction that posts it
async function writeEntryRow(transaction, voucherId, screen, { header, entries }, userName) {
  const stamp = nowIso();
  const values = ENTRY_COLUMNS.map((column) =>
    header[column] === undefined || header[column] === '' ? null : header[column],
  );
  const existing = await selectRows('SELECT id FROM AccVoucherEntry WHERE voucherId = ?', [voucherId], transaction);
  if (existing.length) {
    await runSql(
      `UPDATE AccVoucherEntry SET screen = ?, ${ENTRY_COLUMNS.map((column) => column + ' = ?').join(', ')}, entries = ?, modifiedBy = ?, updatedAt = ? WHERE voucherId = ?`,
      [screen, ...values, JSON.stringify(entries), userName || null, stamp, voucherId],
      transaction,
    );
    return;
  }
  await runSql(
    `INSERT INTO AccVoucherEntry (voucherId, screen, ${ENTRY_COLUMNS.join(', ')}, entries, enteredBy, createdAt, updatedAt) VALUES (?,?,${placeholders(ENTRY_COLUMNS)},?,?,?,?)`,
    [voucherId, screen, ...values, JSON.stringify(entries), userName || null, stamp, stamp],
    transaction,
  );
}

// the posting services say why a voucher is refused in plain words: the screen gets them as its own refusals do
const asRefusal = (error) => (error.statusCode || error.status ? error : badRequest(error.message));

/** Save: the voucher is checked, posted and numbered, and its boxes are kept with it. Answers its id. */
export async function createEntryVoucher(screenName, body, user) {
  const screen = screenOf(screenName);
  await ensureVoucherEntryTable();
  const voucher = await prepared(screen, body);
  const { header, posting } = voucher;
  const voucherBody = {
    voucherTypeId: await voucherTypeIdOf(baseTypeOf(screen)),
    voucherNumber: '',
    date: header.date,
    narration: header.narration,
    details: posting.details,
    allocations: posting.allocations,
    jobNo: posting.jobNo,
    branchCode: header.branchCode,
    ownBranch: header.branchCode,
    division: header.division,
    refNo: voucher.refNo,
  };
  const onHold = screen === 'payment' ? await heldBillRefusal(voucherBody) : null;
  if (onHold) throw badRequest(onHold);
  try {
    const saved = await createVoucher(voucherBody, user, async (posted, transaction) => {
      if (!String(posted.voucherNumber || '').trim()) {
        const number = NUMBER_PREFIX[screen] + '/' + posted.id;
        await runSql('UPDATE Vouchers SET voucherNumber = ? WHERE id = ?', [number, posted.id], transaction);
      }
      await writeEntryRow(transaction, posted.id, screen, voucher, user.name);
    });
    return { id: saved.data.id };
  } catch (error) {
    throw asRefusal(error);
  }
}

const storedVoucher = async (voucherId) =>
  (
    await selectRows(
      'SELECT v.*, t.name typeName, t.baseType FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId WHERE v.id = ?',
      [voucherId],
    )
  )[0];

async function voucherOfScreen(screen, voucherId) {
  const voucher = await storedVoucher(voucherId);
  if (!voucher) throw notFound('Voucher not found');
  if (!shownTypesOf(screen).includes(voucher.baseType)) {
    throw badRequest(
      'Voucher ' + voucher.voucherNumber + ' is a ' + voucher.typeName + ' - open it from its own screen',
    );
  }
  // a payment or journal made on another screen keeps that screen's boxes: it is opened and changed only there
  const made = (await selectRows('SELECT screen FROM AccVoucherEntry WHERE voucherId = ?', [voucher.id]))[0];
  if (made && OTHER_SCREENS[made.screen]) {
    throw badRequest('Voucher ' + voucher.voucherNumber + ' ' + OTHER_SCREENS[made.screen]);
  }
  return voucher;
}

/** Modify: checked and posted again in place (it goes back for approval); the branch and number stay as they are. */
export async function modifyEntryVoucher(screenName, voucherId, body, userName) {
  const screen = screenOf(screenName);
  await ensureVoucherEntryTable();
  const before = await voucherOfScreen(screen, voucherId);
  const reversal = await reversalOf(before.id);
  if (reversal) {
    throw badRequest('This voucher has a cheque reversal (' + reversal.voucherNumber + ') - delete the reversal first');
  }
  // the branch decides the number the voucher already has: it stays as it was saved
  const sentHeader = { ...((body && body.header) || {}) };
  if (before.branchCode) sentHeader.branchCode = before.branchCode;
  if (before.division) sentHeader.division = before.division;
  const voucher = await prepared(screen, { ...body, header: sentHeader });
  const { header, posting } = voucher;
  await modifyVoucher(
    Number(voucherId),
    {
      date: header.date,
      narration: header.narration,
      refNo: voucher.refNo || '',
      jobNo: posting.jobNo || '',
      branchCode: header.branchCode,
      details: posting.details,
      allocations: posting.allocations,
    },
    userName,
    async (transaction) => {
      // a voucher of the earlier screen may have no division yet: the one picked now is kept with it
      if (!before.division)
        await runSql(
          'UPDATE Vouchers SET division = ? WHERE id = ?',
          [header.division, Number(voucherId)],
          transaction,
        );
      await writeEntryRow(transaction, Number(voucherId), screen, voucher, userName);
    },
  );
}

const voucherSummary = (voucher) => ({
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
});

const voucherHeader = (voucher) => ({
  branchCode: voucher.branchCode,
  division: voucher.division,
  date: voucher.date,
  narration: voucher.narration,
});

/**
 * A saved voucher as its screen shows it. One made on the earlier screen has no boxes of its own: they are read back
 * from its lines when the lines fit, and it is only shown (its Dr / Cr lines) when they do not.
 */
export async function getEntryVoucher(screenName, voucherId) {
  const screen = screenOf(screenName);
  await ensureVoucherEntryTable();
  const voucher = await voucherOfScreen(screen, voucherId);
  const lines = await selectRows(
    'SELECT d.*, l.name ledgerName, g.name groupName FROM VoucherDetails d JOIN AccountLedgers l ON l.id = d.ledgerId LEFT JOIN AccountGroups g ON g.id = l.groupId WHERE d.voucherId = ? ORDER BY d.id',
    [voucher.id],
  );
  const answer = { voucher: voucherSummary(voucher), lines, reversal: await reversalOf(voucher.id) };
  const row = (await selectRows('SELECT * FROM AccVoucherEntry WHERE voucherId = ?', [voucher.id]))[0];
  if (row && row.screen === screen) {
    const boxes = Object.fromEntries(ENTRY_COLUMNS.map((column) => [column, row[column]]));
    const header = { ...boxes, ...voucherHeader(voucher) };
    return {
      ...answer,
      header: screen === JOURNAL ? cleanJournalHeader(header) : cleanCashHeader(screen, header),
      entries: listOf(row.entries),
      enteredBy: row.enteredBy,
      modifiedBy: row.modifiedBy,
    };
  }
  const allocations = await selectRowsOrEmpty(
    'SELECT a.ledgerId, a.againstVoucherId, a.refNo, a.amount, b.voucherNumber againstNo, b.date againstDate FROM VoucherAllocations a LEFT JOIN Vouchers b ON b.id = a.againstVoucherId WHERE a.voucherId = ?',
    [voucher.id],
  );
  const stored = { ...voucher, lines, allocations };
  if (screen === JOURNAL) {
    const old = journalLinesFromOld(stored);
    return {
      ...answer,
      isFromEarlierScreen: true,
      header: cleanJournalHeader(old.header),
      entries: old.lines.map(cleanJournalLine),
    };
  }
  const old = cashEntriesFromLines(screen, stored);
  if (!old) return { ...answer, isFromEarlierScreen: true, header: null, entries: null };
  return {
    ...answer,
    isFromEarlierScreen: true,
    header: cleanCashHeader(screen, old.header),
    entries: old.entries.map((entry) => cleanCashEntry(screen, entry)),
  };
}

// ---- the search above the entry boxes

const PENDING = "coalesce(v.status, 'Pending') NOT IN ('Approved', 'Rejected', 'Returned')";
const HAS_LEDGER = 'EXISTS (SELECT 1 FROM VoucherDetails d1 WHERE d1.voucherId = v.id AND d1.ledgerId = ?)';
const BOOK_GROUP =
  'SELECT 1 FROM AccountLedgers bl JOIN AccountGroups bg ON bg.id = bl.groupId WHERE bl.id = e.bookLedgerId AND lower(bg.name)';

function searchFilter(screen, query) {
  const shownTypes = shownTypesOf(screen);
  const where = [`t.baseType IN (${placeholders(shownTypes)})`];
  const values = [...shownTypes];
  const add = (condition, ...added) => {
    where.push(condition);
    values.push(...added);
  };
  const dateColumn = query.dateBasis === 'chq' ? 'e.chqDate' : 'v.date';
  if (query.from) add(dateColumn + ' >= ?', query.from);
  if (query.to) add(dateColumn + ' <= ?', query.to);
  const scope = query.scope || 'company';
  if (scope !== 'company' && query.branch) add('v.branchCode = ?', String(query.branch).toUpperCase());
  if (scope === 'division' && query.division) add('v.division = ?', String(query.division).toUpperCase());
  if (Number(query.ledgerId)) add(HAS_LEDGER, Number(query.ledgerId));
  if (Number(query.bookLedgerId)) add(HAS_LEDGER.replace(/d1/g, 'd2'), Number(query.bookLedgerId));
  if (query.voucherType === 'Cash') add(`EXISTS (${BOOK_GROUP} LIKE '%cash%')`);
  if (query.voucherType === 'Bank') add(`EXISTS (${BOOK_GROUP} NOT LIKE '%cash%')`);
  if (query.status === 'Pending') add(PENDING);
  else if (query.status) add('v.status = ?', query.status);
  if (query.vno) add('v.voucherNumber LIKE ?', like(query.vno));
  if (query.amount && Number.isFinite(Number(query.amount))) add('abs(v.totalAmount - ?) < 0.01', Number(query.amount));
  if (query.chqNo) add('(e.chqNo LIKE ? OR v.refNo LIKE ?)', like(query.chqNo), like(query.chqNo));
  if (query.billNo) {
    add(
      'EXISTS (SELECT 1 FROM VoucherAllocations a LEFT JOIN Vouchers b ON b.id = a.againstVoucherId WHERE a.voucherId = v.id AND (a.refNo LIKE ? OR b.voucherNumber LIKE ?))',
      like(query.billNo),
      like(query.billNo),
    );
  }
  if (query.narration) add('v.narration LIKE ?', like(query.narration));
  if (query.pdc === '1') add("e.payBy = 'PDC'");
  if (query.referenceNo)
    add('(v.refNo LIKE ? OR e.referenceNo LIKE ?)', like(query.referenceNo), like(query.referenceNo));
  if (['Dr', 'Cr'].includes(query.dc) && Number(query.dcAmount) > 0) {
    add(
      'EXISTS (SELECT 1 FROM VoucherDetails d3 WHERE d3.voucherId = v.id AND d3.dc = ? AND abs(d3.amount - ?) < 0.01)',
      query.dc,
      Number(query.dcAmount),
    );
  }
  return { where, values };
}

/** The vouchers of a screen for its search boxes, latest first, at most 500, each with its accounts. */
export async function searchEntryVouchers(screenName, query) {
  const screen = screenOf(screenName);
  await ensureVoucherEntryTable();
  // the division of a voucher is kept in a column the number series adds; a search may run before any series has
  await addColumnIfMissing('Vouchers', 'division', 'NVARCHAR(MAX)');
  const { where, values } = searchFilter(screen, query || {});
  const vouchers = await selectRows(
    `SELECT TOP ${LIST_LIMIT} v.id, v.voucherNumber, v.date, v.refNo, v.jobNo, v.narration, v.totalAmount, v.status, v.branchCode, v.division, t.name typeName,
        e.payBy, e.chqNo, e.chqDate, e.referenceNo, e.bookLedgerId
        FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId LEFT JOIN AccVoucherEntry e ON e.voucherId = v.id
        WHERE ${where.join(' AND ')} ORDER BY v.date DESC, v.id DESC`,
    values,
  );
  if (!vouchers.length) return [];
  const ids = vouchers.map((voucher) => voucher.id);
  const lines = await selectRows(
    `SELECT d.voucherId, d.dc, d.amount, l.name ledgerName FROM VoucherDetails d JOIN AccountLedgers l ON l.id = d.ledgerId WHERE d.voucherId IN (${placeholders(ids)}) ORDER BY d.id`,
    ids,
  );
  const linesOf = new Map(ids.map((id) => [Number(id), []]));
  for (const line of lines)
    linesOf.get(Number(line.voucherId)).push({ name: line.ledgerName, dc: line.dc, amount: line.amount });
  return vouchers.map((voucher) => ({
    ...voucher,
    status: voucher.status || 'Pending',
    accounts: linesOf.get(Number(voucher.id)),
  }));
}

// ---- checks made as a box is left

/** Whether a Reference No or a CHQ/DD No is already on another voucher of the screen; the words to show, or nothing. */
export async function entryRepeats(screenName, query) {
  const screen = screenOf(screenName);
  await ensureVoucherEntryTable();
  const exceptId = Number(query.exceptId) || 0;
  const otherWith = async (column, value) =>
    (
      await selectRows(
        `SELECT TOP 1 v.id, v.voucherNumber FROM AccVoucherEntry e JOIN Vouchers v ON v.id = e.voucherId WHERE e.screen = ? AND e.${column} = ? AND v.id <> ?`,
        [screen, String(value).trim(), exceptId],
      )
    )[0];
  const answer = {};
  const title = screen === 'payment' ? 'Payment' : 'Receipt';
  if (String(query.referenceNo || '').trim()) {
    const other = await otherWith('referenceNo', query.referenceNo);
    if (other) answer.referenceNo = 'Reference number already exists with ' + title + ' ID ' + other.voucherNumber;
  }
  if (String(query.chqNo || '').trim()) {
    const other = await otherWith('chqNo', query.chqNo);
    if (other) answer.chqNo = 'Cheque/DD/Transaction No is already exist in Voucher no ' + other.voucherNumber;
  }
  return answer;
}

/** The TDS rate the Payment Voucher starts with for an account on a date. */
export async function entryTdsRate(query) {
  await ensureLedgerColumns();
  const ledger = (
    await selectRows(
      'SELECT id, pan, isTdsApplicable, tdsNatureId, deducteeType, isTdsExempt, tdsExemptions, partyTdsLedgerId FROM AccountLedgers WHERE id = ?',
      [Number(query.ledgerId) || 0],
    )
  )[0];
  if (!ledger) throw notFound('Account not found');
  const date = String(query.date || '').slice(0, 10) || localToday();
  const answer = tdsRateFor({
    ledger: { ...ledger, tdsExemptions: listOf(ledger.tdsExemptions) },
    natures: await listTdsSchedule(),
    date,
  });
  return { ...answer, tdsLedgerId: ledger.partyTdsLedgerId || null };
}
