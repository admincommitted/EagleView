import { createVoucher, heldBillRefusal } from '../../voucher/voucher.service.js';
import { deleteVoucher, modifyVoucher } from '../voucher-changes/voucherChanges.service.js';
import { runSql, selectRows } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { ensureRemittanceClubsTable, ensureVoucherEntryTable } from '../shared/hubTables.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { listOf } from '../ledgers/ledgerAccountRules.js';
import { bookKindOf, foreignBillsOf } from './remittanceOnAccount.service.js';
import {
  PAYABLE,
  RECEIVABLE,
  cleanClubHeader,
  cleanClubLine,
  cleanClubPosting,
  clubPostingOf,
  clubPostingProblem,
  clubProblem,
  clubTotalsOf,
} from './remittanceClubbingRules.js';

// Remittance (Clubbing & Posting), as on iCAFFE. A clubbing is a row of AccRemittanceClubs: the invoices of a tie-up
// agent brought under one Remittance No. Posting it makes a Receipt (the agent remits to us) or a Payment (we remit to
// it) through the same service every other screen uses; the voucher's row in AccVoucherEntry has screen 'remclub'.
// What an invoice is in foreign currency, and what is still open on it, is read from the books each time.

export const CLUB_SCREEN = 'remclub';
const LIST_LIMIT = 500;
// the voucher number of a posting whose branch has no number series
const NUMBER_PREFIX = 'RP';
// shown for the voucher no of a posting whose voucher belongs to a branch outside the top bar's
const OTHER_BRANCH_VOUCHER = '(voucher of another branch)';

const like = (words) => '%' + words + '%';
const localToday = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join(
    '-',
  );
};
const asRefusal = (error) => (error.statusCode || error.status ? error : badRequest(error.message));

// the invoices that sit in another clubbing not yet posted: they are not offered a second time
async function clubbedElsewhere(exceptClubId) {
  const rows = await selectRows('SELECT entries FROM AccRemittanceClubs WHERE voucherId IS NULL AND id <> ?', [
    Number(exceptClubId) || 0,
  ]);
  return new Set(rows.flatMap((row) => listOf(row.entries, [])).map((line) => Number(line.voucherId)));
}

/**
 * The agent's foreign-currency invoices still open: what it owes us (side R) and what we owe it (side P; in its
 * creditor account when it has one). The set-off of the clubbing's own posting counts as open (`ownVoucherId`).
 */
async function agentInvoices({ partyLedgerId, creditorLedgerId, exceptClubId, ownVoucherId }) {
  if (!partyLedgerId) return [];
  const taken = await clubbedElsewhere(exceptClubId);
  const receivable = await foreignBillsOf(partyLedgerId, 'Inward', ownVoucherId);
  const payable = await foreignBillsOf(creditorLedgerId || partyLedgerId, 'Outward', ownVoucherId);
  return [
    ...receivable.map((bill) => ({ ...bill, side: RECEIVABLE })),
    ...payable.map((bill) => ({ ...bill, side: PAYABLE })),
  ].filter((bill) => !taken.has(bill.voucherId));
}

/** Query of step 1: the agent's invoices that can be clubbed, between two dates and by Invoice No. */
export async function invoicesToClub(query) {
  await ensureRemittanceClubsTable();
  const invoiceNo = String(query.invoiceNo || '')
    .trim()
    .toLowerCase();
  const invoices = await agentInvoices({
    partyLedgerId: Number(query.partyLedgerId) || 0,
    creditorLedgerId: Number(query.creditorLedgerId) || 0,
    exceptClubId: Number(query.exceptId) || 0,
    ownVoucherId: 0,
  });
  return invoices.filter(
    (bill) =>
      (!query.from || bill.billDate >= query.from) &&
      (!query.to || bill.billDate <= query.to) &&
      (!invoiceNo || bill.billNo.toLowerCase().includes(invoiceNo)),
  );
}

// The stored clubbing, with its voucher when it is posted. While a screen only reads, a voucher is looked for within
// the branches of the top bar, so the voucher of another branch is not found here: the clubbing still counts as
// posted, and nothing is changed on reading. (A voucher deleted from another screen undoes the link itself - see
// deleteVoucher.)
async function storedClub(clubId) {
  await ensureRemittanceClubsTable();
  const club = (await selectRows('SELECT * FROM AccRemittanceClubs WHERE id = ?', [Number(clubId) || 0]))[0];
  if (!club) throw notFound('Remittance not found');
  const found = club.voucherId
    ? await selectRows('SELECT id, voucherNumber, date, status FROM Vouchers WHERE id = ?', [club.voucherId])
    : [];
  return { ...club, voucher: found[0] || null };
}

// the clubbing as the screen sends it: its invoices read again from the books, checked
async function preparedClub(body, club) {
  const header = cleanClubHeader((body && body.header) || {});
  const invoices = await agentInvoices({
    partyLedgerId: header.partyLedgerId,
    creditorLedgerId: header.creditorLedgerId,
    exceptClubId: club ? club.id : 0,
    ownVoucherId: club ? club.voucherId : 0,
  });
  const lines = (Array.isArray(body && body.lines) ? body.lines : []).map((line) => {
    const bill = invoices.find((entry) => entry.voucherId === Number(line.voucherId));
    if (!bill) {
      throw badRequest(
        'Invoice ' +
          (line.billNo || '') +
          ' is not an open foreign-currency invoice of this agent, or sits in another clubbing - Query again',
      );
    }
    return cleanClubLine({ ...bill, tdsFc: line.tdsFc });
  });
  const problem = clubProblem(header, lines, { today: localToday() });
  if (problem) throw badRequest(problem);
  return { header, lines, totals: clubTotalsOf(header, lines) };
}

const clubColumnsOf = (club) => [
  club.header.date,
  club.header.partyLedgerId,
  club.header.creditorLedgerId,
  club.totals.currency,
  club.header.branchCode,
  club.header.division,
  club.totals.fcAmount,
  club.totals.total,
  JSON.stringify(club.header),
  JSON.stringify(club.lines),
];

/** Club Invoices: the ticked invoices go under a new Remittance No. */
export async function createClub(body, user) {
  await ensureRemittanceClubsTable();
  const club = await preparedClub(body, null);
  const stamp = nowIso();
  // the row is written under a token of its own, read back by it, and then given its Remittance No (which has its id)
  const token = 'NEW-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
  await runSql(
    'INSERT INTO AccRemittanceClubs (remittanceNo, date, partyLedgerId, creditorLedgerId, currency, branchCode, division, fcAmount, total, header, entries, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [token, ...clubColumnsOf(club), user.name || null, stamp, stamp],
  );
  const made = (await selectRows('SELECT id FROM AccRemittanceClubs WHERE remittanceNo = ?', [token]))[0];
  const remittanceNo = ['RC', club.header.branchCode, club.header.division, made.id].join('/');
  await runSql('UPDATE AccRemittanceClubs SET remittanceNo = ? WHERE id = ?', [remittanceNo, made.id]);
  return { id: made.id, remittanceNo };
}

const POSTED = 'This remittance is posted - a posted invoice cannot be changed. Delete the posting first';

/** Modify of step 1: the clubbing is checked and written again. Not once it is posted. */
export async function modifyClub(clubId, body, userName) {
  const before = await storedClub(clubId);
  if (before.voucherId) throw badRequest(POSTED);
  const header = { ...((body && body.header) || {}), branchCode: before.branchCode, division: before.division };
  const club = await preparedClub({ ...body, header }, before);
  await runSql(
    'UPDATE AccRemittanceClubs SET date = ?, partyLedgerId = ?, creditorLedgerId = ?, currency = ?, branchCode = ?, division = ?, fcAmount = ?, total = ?, header = ?, entries = ?, modifiedBy = ?, updatedAt = ? WHERE id = ?',
    [...clubColumnsOf(club), userName || null, nowIso(), before.id],
  );
}

/** Delete of step 1: the Remittance No goes; its invoices can be clubbed again. Not once it is posted. */
export async function deleteClub(clubId) {
  const before = await storedClub(clubId);
  if (before.voucherId) throw badRequest(POSTED);
  await runSql('DELETE FROM AccRemittanceClubs WHERE id = ?', [before.id]);
}

// the stored clubbing with its invoices as the books have them now
async function currentClub(club) {
  const header = cleanClubHeader(listOf(club.header, {}));
  const invoices = await agentInvoices({
    partyLedgerId: header.partyLedgerId,
    creditorLedgerId: header.creditorLedgerId,
    exceptClubId: club.id,
    ownVoucherId: club.voucherId || 0,
  });
  const stored = listOf(club.entries, []);
  const lines = stored.map((line) => {
    const bill = invoices.find((entry) => entry.voucherId === Number(line.voucherId));
    // an invoice settled elsewhere since it was clubbed shows nothing open: posting it is refused
    return cleanClubLine(bill ? { ...bill, tdsFc: line.tdsFc } : { ...line, openFc: 0 });
  });
  return { header, lines };
}

/** A clubbing as the screen shows it: its boxes, invoices and totals, and its posting when there is one. */
export async function getClub(clubId) {
  const club = await storedClub(clubId);
  const { header, lines } = await currentClub(club);
  return {
    club: {
      id: club.id,
      remittanceNo: club.remittanceNo,
      voucherId: club.voucherId || null,
      voucherNumber: club.voucher ? club.voucher.voucherNumber : club.voucherId ? OTHER_BRANCH_VOUCHER : '',
      voucherStatus: club.voucher ? club.voucher.status || 'Pending' : '',
      enteredBy: club.enteredBy,
      modifiedBy: club.modifiedBy,
      createdAt: club.createdAt,
      updatedAt: club.updatedAt,
    },
    header,
    lines,
    totals: clubTotalsOf(header, lines),
    posting: listOf(club.posting, null),
  };
}

/** The clubbings for the query strip, latest first, at most 500. */
export async function searchClubs(query) {
  await ensureRemittanceClubsTable();
  const filter = query || {};
  const where = ['1 = 1'];
  const values = [];
  const add = (condition, ...added) => {
    where.push(condition);
    values.push(...added);
  };
  if (filter.from) add('c.date >= ?', filter.from);
  if (filter.to) add('c.date <= ?', filter.to);
  if (Number(filter.ledgerId)) add('c.partyLedgerId = ?', Number(filter.ledgerId));
  if (filter.remittanceNo) add('c.remittanceNo LIKE ?', like(filter.remittanceNo));
  if (filter.vno) add('v.voucherNumber LIKE ?', like(filter.vno));
  if (filter.billNo) add('c.entries LIKE ?', like('"billNo":"' + String(filter.billNo).replace(/["\\%_[\]]/g, '')));
  return selectRows(
    `SELECT TOP ${LIST_LIMIT} c.id, c.remittanceNo, c.date, c.currency, c.fcAmount, c.total, c.voucherId, p.name partyName, v.voucherNumber, v.date voucherDate
        FROM AccRemittanceClubs c LEFT JOIN AccountLedgers p ON p.id = c.partyLedgerId LEFT JOIN Vouchers v ON v.id = c.voucherId
        WHERE ${where.join(' AND ')} ORDER BY c.date DESC, c.id DESC`,
    values,
  );
}

// the posting as the screen sends it, against the clubbing as the books have it now
async function preparedPosting(club, body) {
  const { header, lines } = await currentClub(club);
  const stale = lines.find((line) => !(line.openFc > 0));
  if (stale) throw badRequest('Invoice ' + stale.billNo + ' is no longer open - take it out of the clubbing first');
  const posting = cleanClubPosting((body && body.posting) || {});
  const bankKind = await bookKindOf(posting.bankLedgerId);
  const problem = clubPostingProblem(header, lines, posting, { today: localToday(), bankKind });
  if (problem) throw badRequest(problem);
  return { header, lines, posting, posted: clubPostingOf(header, lines, posting) };
}

const voucherBodyOf = (prepared) => ({
  date: prepared.posting.date,
  narration: prepared.posting.narration,
  refNo: prepared.posted.refNo,
  jobNo: prepared.posted.jobNo,
  branchCode: prepared.header.branchCode,
  details: prepared.posted.details,
  allocations: prepared.posted.allocations,
});

// the voucher's boxes for the searches, and the posting kept with the clubbing, in the transaction that posts
async function writePostingRows(transaction, voucherId, club, prepared, userName) {
  const stamp = nowIso();
  const boxes = [
    prepared.posting.bankLedgerId,
    club.remittanceNo,
    prepared.posting.chqNo,
    prepared.posting.chqDate,
    prepared.posted.totals.currency,
    prepared.posting.exRate,
    JSON.stringify({ clubId: club.id }),
  ];
  const existing = await selectRows('SELECT id FROM AccVoucherEntry WHERE voucherId = ?', [voucherId], transaction);
  if (existing.length) {
    await runSql(
      'UPDATE AccVoucherEntry SET screen = ?, bookLedgerId = ?, referenceNo = ?, chqNo = ?, chqDate = ?, currency = ?, exRate = ?, entries = ?, modifiedBy = ?, updatedAt = ? WHERE voucherId = ?',
      [CLUB_SCREEN, ...boxes, userName || null, stamp, voucherId],
      transaction,
    );
  } else {
    await runSql(
      'INSERT INTO AccVoucherEntry (voucherId, screen, bookLedgerId, referenceNo, chqNo, chqDate, currency, exRate, entries, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [voucherId, CLUB_SCREEN, ...boxes, userName || null, stamp, stamp],
      transaction,
    );
  }
  await runSql(
    'UPDATE AccRemittanceClubs SET voucherId = ?, posting = ?, modifiedBy = ?, updatedAt = ? WHERE id = ?',
    [voucherId, JSON.stringify(prepared.posting), userName || null, stamp, club.id],
    transaction,
  );
}

/** Preview: what Post Invoice would write, with the names of the accounts; nothing is saved. */
export async function previewClubPosting(clubId, body) {
  const club = await storedClub(clubId);
  const prepared = await preparedPosting(club, body);
  const ids = [...new Set(prepared.posted.details.map((line) => line.ledgerId))];
  const names = await selectRows(
    `SELECT id, name FROM AccountLedgers WHERE id IN (${ids.map(() => '?').join(',')})`,
    ids,
  );
  const nameOf = (id) => (names.find((ledger) => Number(ledger.id) === Number(id)) || {}).name || '';
  return {
    lines: prepared.posted.details.map((line) => ({ ...line, ledgerName: nameOf(line.ledgerId) })),
    totals: prepared.posted.totals,
  };
}

/** Post Invoice: the remittance of the clubbing is posted - a Receipt when the agent remits, a Payment when we do. */
export async function postClub(clubId, body, user) {
  await ensureVoucherEntryTable();
  const club = await storedClub(clubId);
  if (club.voucherId) {
    const number = club.voucher ? ' (' + club.voucher.voucherNumber + ')' : '';
    throw badRequest('This remittance is already posted' + number + ' - use Modify');
  }
  const prepared = await preparedPosting(club, body);
  const baseType = prepared.posted.totals.direction === 'Outward' ? 'Payment' : 'Receipt';
  const type = (await selectRows('SELECT TOP 1 id FROM VoucherTypes WHERE baseType = ? ORDER BY id', [baseType]))[0];
  if (!type) throw badRequest('Voucher type "' + baseType + '" is missing - add it in Masters first');
  const voucherBody = {
    ...voucherBodyOf(prepared),
    voucherTypeId: type.id,
    voucherNumber: '',
    ownBranch: prepared.header.branchCode,
    division: prepared.header.division,
  };
  // a bill whose payment is on hold is not settled from here either
  const onHold = prepared.lines.some((line) => line.side === PAYABLE) ? await heldBillRefusal(voucherBody) : null;
  if (onHold) throw badRequest(onHold);
  try {
    const saved = await createVoucher(voucherBody, user, async (posted, transaction) => {
      if (!String(posted.voucherNumber || '').trim()) {
        const number = NUMBER_PREFIX + '/' + posted.id;
        await runSql('UPDATE Vouchers SET voucherNumber = ? WHERE id = ?', [number, posted.id], transaction);
      }
      await writePostingRows(transaction, posted.id, club, prepared, user.name);
    });
    return { voucherId: saved.data.id };
  } catch (error) {
    throw asRefusal(error);
  }
}

/** Modify of step 2: the posted voucher is checked and posted again in place (it goes back for approval). */
export async function modifyClubPosting(clubId, body, userName) {
  await ensureVoucherEntryTable();
  const club = await storedClub(clubId);
  if (!club.voucherId) throw badRequest('This remittance is not posted yet - use Post Invoice');
  const prepared = await preparedPosting(club, body);
  const changes = { ...voucherBodyOf(prepared), jobNo: prepared.posted.jobNo || '' };
  await modifyVoucher(club.voucherId, changes, userName, (transaction) =>
    writePostingRows(transaction, club.voucherId, club, prepared, userName),
  );
}

/** Delete of step 2: the voucher goes out of the books; the clubbing stays, to be changed or posted again. */
export async function deleteClubPosting(clubId, userName) {
  const club = await storedClub(clubId);
  if (!club.voucherId) throw badRequest('This remittance is not posted');
  // a voucher that is no longer in the books leaves only the link to undo
  if (club.voucher) await deleteVoucher(club.voucherId, userName);
  await runSql('UPDATE AccRemittanceClubs SET voucherId = NULL, updatedAt = ? WHERE id = ?', [nowIso(), club.id]);
}
