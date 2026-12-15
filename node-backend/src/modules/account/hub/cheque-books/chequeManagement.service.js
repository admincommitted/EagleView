import { QueryTypes } from 'sequelize';
import { sequelize } from '../../../../config/database.js';
import { current as currentScope } from '../../../../middlewares/branchScope.middleware.js';
import { VALID_VOUCHER, runSql, selectRows, selectRowsOrEmpty, sqlPlaceholders } from '../shared/hubQuery.service.js';
import { nowIso, round2 } from '../shared/hubFormat.service.js';
import { ensureChequeLeavesTable } from '../shared/hubTables.service.js';
import { ensureMasterTable } from '../shared/masterDefinitions.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import {
  NO_CHEQUE,
  bookRangeOf,
  booksOverlap,
  cancelProblem,
  chequeKeyOf,
  chequeQueryProblem,
  cleanChequeQuery,
  cleanNewBook,
  keepsCheque,
  leafKey,
  leafStatusOf,
  leavesOf,
  newBookProblem,
  uncancelProblem,
} from './chequeLeafRules.js';

// Cheque Book Management laid out as on iCAFFE: cheque leaves are added a book at a time (AccChequeBooks, one row
// per book - its leaves are counted from the first and last number), listed leaf by leaf with their status, and
// cancelled or un-cancelled with a remark (AccChequeLeaves). A leaf is issued when a payment on the book's bank
// carries its number; nothing on this screen issues one.

// the grid shows this many leaves; the search says how many there are
const ROW_LIMIT = 2000;
const ID_BATCH = 500;
const CANCELLED = 'CANCELLED';
const dayOf = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  return value ? String(value).slice(0, 10) : '';
};

// a leaf is issued whichever branch wrote the cheque: this read sees the vouchers of every branch, also while the
// request is limited to the branch of the top bar
const selectEveryBranch = (sql, replacements = []) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT, __noScope: true });

// whether the user may see the party and amount of a voucher of this branch (a voucher without one counts as the
// default branch)
function branchSeen() {
  const scope = currentScope();
  if (!scope || !scope.list) return () => true;
  return (branchCode) => scope.list.includes(String(branchCode || scope.def || '').toUpperCase());
}

// the cheque books, of one bank or of all; a database where none was ever added has no table of them yet. The bank
// of a book comes back as a number or as text, by the type its column was made with: here it is always a number.
async function booksOf(bankLedgerId, bookId) {
  const books = await selectRowsOrEmpty(
    `SELECT b.*, l.name bankName FROM AccChequeBooks b LEFT JOIN AccountLedgers l ON l.id = b.bankLedgerId
      WHERE (? = 0 OR b.bankLedgerId = ?) AND (? = 0 OR b.id = ?) ORDER BY l.name, b.bankLedgerId, b.id`,
    [bankLedgerId, bankLedgerId, bookId, bookId],
  );
  return books.map((book) => ({ ...book, bankLedgerId: Number(book.bankLedgerId) || 0 }));
}

/**
 * The payments that carry a cheque no, by bank and leaf: Map(bankLedgerId -> Map(leaf key -> payment)). When two
 * payments carry the same number the earlier one has the leaf.
 */
async function chequePayments(bankIds) {
  const byBank = new Map(bankIds.map((id) => [id, new Map()]));
  if (!bankIds.length) return byBank;
  const marks = sqlPlaceholders(bankIds);
  const lines = await selectEveryBranch(
    `SELECT d.ledgerId bankLedgerId, d.amount, v.id voucherId, v.voucherNumber, v.date, v.refNo, v.branchCode
       FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId
      WHERE ${VALID_VOUCHER} AND d.dc = 'Cr' AND d.ledgerId IN (${marks}) ORDER BY v.date, v.id, d.id`,
    bankIds,
  );
  // the Payment By, CHQ/DD No and Pay To of Payment Voucher; a database where that screen was never used has none
  const entries = await selectRowsOrEmpty(
    `SELECT e.voucherId, e.payBy, e.chqNo, e.payTo FROM AccVoucherEntry e
      WHERE e.voucherId IN (SELECT d.voucherId FROM VoucherDetails d WHERE d.dc = 'Cr' AND d.ledgerId IN (${marks}))`,
    bankIds,
  );
  const entryOf = new Map(entries.map((entry) => [entry.voucherId, entry]));
  for (const line of lines) {
    const entry = entryOf.get(line.voucherId);
    const key = chequeKeyOf(line, entry);
    const ofBank = byBank.get(Number(line.bankLedgerId));
    if (!key || !ofBank || ofBank.has(key)) continue;
    ofBank.set(key, {
      voucherId: line.voucherId,
      voucherNumber: line.voucherNumber || '',
      issueDate: dayOf(line.date),
      amount: round2(line.amount),
      branchCode: line.branchCode,
      payBy: entry ? entry.payBy : '',
      payTo: entry ? entry.payTo || '' : '',
    });
  }
  return byBank;
}

// the party of each of these payments: the largest line of the voucher that is not the bank itself
async function partiesOf(payments) {
  const partyOf = new Map();
  const bankOf = new Map(payments.map((payment) => [payment.voucherId, payment.bankLedgerId]));
  const voucherIds = [...bankOf.keys()];
  for (let start = 0; start < voucherIds.length; start += ID_BATCH) {
    const batch = voucherIds.slice(start, start + ID_BATCH);
    const lines = await selectRows(
      `SELECT d.voucherId, d.ledgerId, d.amount, l.name FROM VoucherDetails d JOIN AccountLedgers l ON l.id = d.ledgerId
        WHERE d.voucherId IN (${sqlPlaceholders(batch)})`,
      batch,
    );
    for (const line of lines) {
      if (Number(line.ledgerId) === bankOf.get(line.voucherId)) continue;
      const known = partyOf.get(line.voucherId);
      if (!known || Number(line.amount) > known.amount) {
        partyOf.set(line.voucherId, { ledgerId: line.ledgerId, name: line.name, amount: Number(line.amount) });
      }
    }
  }
  return partyOf;
}

// every leaf of these books as a row of the grid
async function chequeRows(books) {
  if (!books.length) return { rows: [], cutBooks: [] };
  const bookIds = books.map((book) => book.id);
  const bankIds = [...new Set(books.map((book) => book.bankLedgerId).filter(Boolean))];
  const cancelled = await selectRowsOrEmpty(
    `SELECT bookId, chequeNo, reason FROM AccChequeLeaves WHERE status = ? AND bookId IN (${sqlPlaceholders(bookIds)})`,
    [CANCELLED, ...bookIds],
  );
  const reasonOf = new Map(cancelled.map((mark) => [mark.bookId + ':' + leafKey(mark.chequeNo), mark.reason || '']));
  const branches = await selectRowsOrEmpty('SELECT branchCode, branchName FROM CompanyBranches');
  const branchName = new Map(
    branches.map((branch) => [String(branch.branchCode || '').toUpperCase(), branch.branchName]),
  );
  const paymentsByBank = await chequePayments(bankIds);
  const isSeen = branchSeen();

  const rows = [];
  const cutBooks = [];
  for (const book of books) {
    const { leaves, isCut } = leavesOf(book);
    if (isCut) cutBooks.push(book.fromNo + ' - ' + book.toNo);
    const payments = paymentsByBank.get(book.bankLedgerId) || new Map();
    const branchCode = String(book.branchCode || '').toUpperCase();
    for (const leaf of leaves) {
      const payment = payments.get(leaf.key) || null;
      const markKey = book.id + ':' + leaf.key;
      const mayShow = payment && isSeen(payment.branchCode);
      rows.push({
        key: book.id + ':' + leaf.chequeNo,
        bookId: book.id,
        bankLedgerId: book.bankLedgerId,
        branchCode,
        branch: branchName.get(branchCode) || branchCode,
        bankName: book.bankName || '',
        partyLedgerId: 0,
        party: '',
        payTo: mayShow ? payment.payTo : '',
        receivedDate: dayOf(book.issuedOn),
        issueDate: payment ? payment.issueDate : '',
        chequeNo: leaf.chequeNo,
        amount: mayShow ? payment.amount : null,
        status: leafStatusOf({ payment, isCancelled: reasonOf.has(markKey) }),
        remarks: reasonOf.get(markKey) || '',
        voucherId: mayShow ? payment.voucherId : null,
        voucherNumber: mayShow ? payment.voucherNumber : '',
      });
    }
  }
  const shown = rows.filter((row) => row.voucherId);
  const partyOf = await partiesOf(shown);
  for (const row of shown) {
    const party = partyOf.get(row.voucherId);
    if (party) Object.assign(row, { partyLedgerId: party.ledgerId, party: party.name });
  }
  return { rows, cutBooks };
}

/** Query: the cheque leaves the boxes of the search ask for. */
export async function queryCheques(rawQuery) {
  const query = cleanChequeQuery(rawQuery);
  const problem = chequeQueryProblem(query);
  if (problem) throw badRequest(problem);
  const { rows, cutBooks } = await chequeRows(await booksOf(query.bankLedgerId, 0));
  const kept = rows.filter((row) => keepsCheque(row, query));
  return { rows: kept.slice(0, ROW_LIMIT), count: kept.length, cutBooks };
}

/**
 * Add New Cheque(s): a cheque book of a bank - its first leaf and how many leaves follow it. A leaf can be in one
 * book of a bank only.
 */
export async function addChequeBook(body) {
  const book = cleanNewBook(body);
  const problem = newBookProblem(book);
  if (problem) throw badRequest(problem);
  await ensureMasterTable('chequebooks');
  await ensureChequeLeavesTable();
  const bank = (await selectRows('SELECT id FROM AccountLedgers WHERE id = ?', [book.bankLedgerId]))[0];
  if (!bank) throw badRequest('Please Select Bank Name');
  const branches = await selectRowsOrEmpty('SELECT branchCode FROM CompanyBranches');
  const isKnownBranch = branches.some((branch) => String(branch.branchCode || '').toUpperCase() === book.branchCode);
  if (branches.length && !isKnownBranch) throw badRequest('Please Select Branch Name');

  const range = bookRangeOf(book.chequeNo, book.count);
  const others = await selectRows('SELECT fromNo, toNo FROM AccChequeBooks WHERE bankLedgerId = ?', [
    book.bankLedgerId,
  ]);
  const clash = others.find((other) => booksOverlap(range, other));
  if (clash) {
    throw badRequest(
      `Cheque No ${range.fromNo} to ${range.toNo} cannot be added - this bank already has the cheques ${clash.fromNo} to ${clash.toNo}`,
    );
  }
  const stamp = nowIso();
  await runSql(
    `INSERT INTO AccChequeBooks (bankLedgerId, bookNo, fromNo, toNo, issuedOn, nextNo, status, branchCode, isActive, createdAt, updatedAt)
     VALUES (?, '', ?, ?, ?, '', 'IN USE', ?, 1, ?, ?)`,
    [book.bankLedgerId, range.fromNo, range.toNo, book.receivedDate, book.branchCode, stamp, stamp],
  );
  return { added: Number(book.count), ...range };
}

// the leaf a Cancel / Un-Cancel names, as it stands now
async function leafNow(body) {
  const bookId = Number(body && body.bookId) || 0;
  const key = leafKey(body && body.chequeNo);
  if (!bookId || !key) throw badRequest(NO_CHEQUE);
  const book = (await booksOf(0, bookId))[0];
  if (!book) throw notFound('Cheque book not found');
  const row = (await chequeRows([book])).rows.find((leaf) => leafKey(leaf.chequeNo) === key);
  if (!row) throw badRequest(NO_CHEQUE);
  return row;
}

/** Cancel Cheque: a leaf not issued is marked cancelled, with the remark typed. */
export async function cancelCheque(body, userName) {
  await ensureChequeLeavesTable();
  const row = await leafNow(body);
  const remarks = String((body && body.remarks) || '').trim();
  const problem = cancelProblem(row, remarks);
  if (problem) throw badRequest(problem);
  const stamp = nowIso();
  await runSql('DELETE FROM AccChequeLeaves WHERE bookId = ? AND chequeNo = ?', [row.bookId, row.chequeNo]);
  await runSql(
    'INSERT INTO AccChequeLeaves (bookId, chequeNo, status, reason, byUser, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [row.bookId, row.chequeNo, CANCELLED, remarks, userName, stamp, stamp],
  );
  return { chequeNo: row.chequeNo, status: 'Cancelled' };
}

/** Un-Cancel Cheque: a cancelled leaf is free to issue again. */
export async function uncancelCheque(body) {
  await ensureChequeLeavesTable();
  const row = await leafNow(body);
  const problem = uncancelProblem(row);
  if (problem) throw badRequest(problem);
  // an older mark may hold the number without its zeros in front
  const marks = await selectRows('SELECT id, chequeNo FROM AccChequeLeaves WHERE bookId = ?', [row.bookId]);
  for (const mark of marks.filter((entry) => leafKey(entry.chequeNo) === leafKey(row.chequeNo))) {
    await runSql('DELETE FROM AccChequeLeaves WHERE id = ?', [mark.id]);
  }
  return { chequeNo: row.chequeNo, status: 'Not Issued' };
}
