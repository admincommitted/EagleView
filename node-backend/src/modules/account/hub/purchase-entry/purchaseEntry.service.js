import { createVoucher } from '../../voucher/voucher.service.js';
import { modifyVoucher } from '../voucher-changes/voucherChanges.service.js';
import { ensureTaxLedgers } from '../voucher-desk/voucherDesk.service.js';
import { listVendorBills } from '../purchase-info/purchaseInfo.service.js';
import { runSql, selectRows } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { ensurePurchaseInfoTable, ensureVoucherEntryTable } from '../shared/hubTables.service.js';
import { ensureLedgerColumns } from '../shared/ledgerColumns.service.js';
import { loadGroupTree } from '../shared/groupTree.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { listOf } from '../ledgers/ledgerAccountRules.js';
import {
  BILL,
  CREDIT_NOTE,
  PURCHASE_SCREENS,
  cleanPurchaseHeader,
  cleanPurchaseLine,
  purchaseInfoOf,
  purchasePostingOf,
  purchaseVoucherProblem,
} from './purchaseInvoiceRules.js';

// The four purchase screens (as on iCAFFE). A bill is posted through the same service every other screen uses. What
// the registers and the payment screens read of it stays in AccPurchaseInfo, as before; the bill as it was typed (its
// boxes and lines) is kept in AccVoucherEntry, so it opens again exactly as it was entered.

const BASE_TYPE = { [BILL]: 'Purchase', [CREDIT_NOTE]: 'Debit Note' };
// the number of a bill whose branch has no number series
const NUMBER_PREFIX = { [BILL]: 'PI', [CREDIT_NOTE]: 'DN' };
const LIST_LIMIT = 500;
const DISCOUNT_LEDGER = 'Discount Received';
const INFO_KEYS = [
  'kind',
  'desk',
  'billNo',
  'billDate',
  'dueDate',
  'isSez',
  'sezType',
  'tds1Amount',
  'tds2Amount',
  'againstVoucherId',
  'holdPayment',
  'holdReason',
];

const screenOf = (name) => {
  if (!PURCHASE_SCREENS[name]) throw notFound('No such purchase screen');
  return name;
};
const kindOf = (value) => (value === CREDIT_NOTE ? CREDIT_NOTE : BILL);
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

// the account a Discount on a bill is credited to; made under Indirect Incomes the first time one is typed
async function discountLedgerId() {
  const find = async () =>
    (await selectRows('SELECT id FROM AccountLedgers WHERE lower(name) = lower(?)', [DISCOUNT_LEDGER]))[0];
  const existing = await find();
  if (existing) return existing.id;
  const { groups } = await loadGroupTree();
  const group =
    groups.find((entry) => /^indirect incomes?$/i.test(String(entry.name).trim())) ||
    groups.find((entry) => entry.nature === 'Income');
  if (!group) throw badRequest('Account group "Indirect Incomes" not found - the Discount has no account to go to');
  const stamp = nowIso();
  await runSql(
    'INSERT INTO AccountLedgers (name, groupId, openingBalance, balanceType, createdAt, updatedAt) VALUES (?,?,0,?,?,?)',
    [DISCOUNT_LEDGER, group.id, 'Cr', stamp, stamp],
  );
  return (await find()).id;
}

async function voucherTypeIdOf(baseType) {
  const type = (await selectRows('SELECT TOP 1 id FROM VoucherTypes WHERE baseType = ? ORDER BY id', [baseType]))[0];
  if (!type) throw badRequest('Voucher type "' + baseType + '" is missing - add it in Masters first');
  return type.id;
}

/** The picked party: its name, whether it is a creditor (a ledger under Sundry Creditors) and whether unregistered. */
async function partyOf(ledgerId) {
  if (!ledgerId) return null;
  await ensureLedgerColumns();
  const ledger = (
    await selectRows('SELECT id, name, groupId, isUnregistered FROM AccountLedgers WHERE id = ?', [ledgerId])
  )[0];
  if (!ledger) return null;
  const { groups, descendants } = await loadGroupTree();
  const creditorGroups = groups.filter((group) => /^sundry creditors?$/i.test(String(group.name).trim()));
  return {
    name: ledger.name,
    isCreditor: descendants(creditorGroups.map((group) => group.id)).has(ledger.groupId),
    isUnregistered: Number(ledger.isUnregistered) === 1,
  };
}

// what is still open on the previous invoice of a credit note; on Modify the credit note's own amount counts again
async function previousLeftOf(header, creditNoteId) {
  if (!header.previousVoucherId) return 0;
  const bill = (await listVendorBills(header.partyLedgerId)).find((row) => Number(row.id) === header.previousVoucherId);
  if (!bill) throw badRequest('Previous Invoice No is not a bill of this party - pick it from the list');
  if (!creditNoteId) return bill.left;
  const own = await selectRows(
    "SELECT d.amount FROM VoucherDetails d JOIN AccPurchaseInfo p ON p.voucherId = d.voucherId WHERE d.voucherId = ? AND d.ledgerId = ? AND d.dc = 'Dr' AND p.againstVoucherId = ?",
    [creditNoteId, header.partyLedgerId, header.previousVoucherId],
  );
  return bill.left + own.reduce((total, row) => total + Number(row.amount), 0);
}

/** The voucher that already carries this party's invoice no (another one than `exceptId`), or nothing. */
async function voucherWithInvoiceNo(kind, header, exceptId) {
  if (!header.invoiceNo || !header.partyLedgerId) return null;
  return (
    await selectRows(
      `SELECT TOP 1 v.voucherNumber FROM AccPurchaseInfo p JOIN Vouchers v ON v.id = p.voucherId
        WHERE p.kind = ? AND upper(p.billNo) = ? AND v.id <> ? AND EXISTS (SELECT 1 FROM VoucherDetails d WHERE d.voucherId = v.id AND d.ledgerId = ?)`,
      [kind, header.invoiceNo.toUpperCase(), Number(exceptId) || 0, header.partyLedgerId],
    )
  )[0];
}
const repeatWords = (voucher) => 'Invoice No is already exist in Voucher no ' + voucher.voucherNumber;

/** The bill as the screen sends it: checked, with what it posts and what the registers keep of it. */
async function prepared(screen, kind, body, voucherId) {
  const sent = body || {};
  const header = cleanPurchaseHeader(screen, kind, sent.header || {});
  const lines = (Array.isArray(sent.lines) ? sent.lines : []).map((line) => cleanPurchaseLine(screen, kind, line));
  const party = await partyOf(header.partyLedgerId);
  const previousLeft = await previousLeftOf(header, voucherId);
  const problem = purchaseVoucherProblem(screen, kind, header, lines, { today: localToday(), party, previousLeft });
  if (problem) throw badRequest(problem);
  const repeat = await voucherWithInvoiceNo(kind, header, voucherId);
  if (repeat) throw badRequest(repeatWords(repeat));
  const tax = { ...(await ensureTaxLedgers()), discount: header.discount > 0 ? await discountLedgerId() : null };
  const posting = purchasePostingOf(screen, kind, header, lines, { tax, partyName: party.name });
  return { kind, header, lines, posting, info: purchaseInfoOf(screen, kind, header, lines, posting.totals) };
}

// the bill's row for the registers and its typed boxes, written in the transaction that posts it
async function writeBillRows(transaction, voucherId, screen, bill, userName) {
  const stamp = nowIso();
  const infoValues = INFO_KEYS.map((key) => bill.info[key]);
  const heldBy = bill.info.holdPayment ? userName || null : null;
  const hasInfo = await selectRows('SELECT id FROM AccPurchaseInfo WHERE voucherId = ?', [voucherId], transaction);
  if (hasInfo.length) {
    await runSql(
      `UPDATE AccPurchaseInfo SET ${INFO_KEYS.map((key) => key + ' = ?').join(', ')}, holdBy = ?, holdAt = ?, updatedAt = ? WHERE voucherId = ?`,
      [...infoValues, heldBy, heldBy ? stamp : null, stamp, voucherId],
      transaction,
    );
  } else {
    await runSql(
      `INSERT INTO AccPurchaseInfo (voucherId, ${INFO_KEYS.join(', ')}, holdBy, holdAt, createdByName, createdAt, updatedAt) VALUES (?,${placeholders(INFO_KEYS)},?,?,?,?,?)`,
      [voucherId, ...infoValues, heldBy, heldBy ? stamp : null, userName || null, stamp, stamp],
      transaction,
    );
  }
  const typed = JSON.stringify({ kind: bill.kind, header: bill.header, lines: bill.lines });
  const hasEntry = await selectRows('SELECT id FROM AccVoucherEntry WHERE voucherId = ?', [voucherId], transaction);
  if (hasEntry.length) {
    await runSql(
      'UPDATE AccVoucherEntry SET screen = ?, costCentreId = ?, entries = ?, modifiedBy = ?, updatedAt = ? WHERE voucherId = ?',
      [screen, bill.header.costCentreId, typed, userName || null, stamp, voucherId],
      transaction,
    );
    return;
  }
  await runSql(
    'INSERT INTO AccVoucherEntry (voucherId, screen, costCentreId, entries, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?)',
    [voucherId, screen, bill.header.costCentreId, typed, userName || null, stamp, stamp],
    transaction,
  );
}

const voucherBodyOf = (bill) => ({
  date: bill.header.date,
  narration: bill.header.narration,
  refNo: bill.header.invoiceNo,
  jobNo: bill.posting.jobNo,
  branchCode: bill.header.branchCode,
  details: bill.posting.details,
  allocations: bill.posting.allocations,
});

/** Save: the bill (or credit note, body.kind = 'cn') is checked, posted and numbered. Answers its id. */
export async function createPurchaseEntry(screenName, body, user) {
  const screen = screenOf(screenName);
  await ensurePurchaseInfoTable();
  await ensureVoucherEntryTable();
  const bill = await prepared(screen, kindOf(body && body.kind), body);
  const voucherBody = {
    ...voucherBodyOf(bill),
    voucherTypeId: await voucherTypeIdOf(BASE_TYPE[bill.kind]),
    voucherNumber: '',
    ownBranch: bill.header.branchCode,
    division: bill.header.division,
  };
  try {
    const saved = await createVoucher(voucherBody, user, async (posted, transaction) => {
      if (!String(posted.voucherNumber || '').trim()) {
        const number = NUMBER_PREFIX[bill.kind] + '/' + posted.id;
        await runSql('UPDATE Vouchers SET voucherNumber = ? WHERE id = ?', [number, posted.id], transaction);
      }
      await writeBillRows(transaction, posted.id, screen, bill, user.name);
    });
    return { id: saved.data.id };
  } catch (error) {
    throw asRefusal(error);
  }
}

async function storedBill(screen, voucherId) {
  const voucher = (
    await selectRows(
      'SELECT v.*, t.name typeName, t.baseType FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId WHERE v.id = ?',
      [voucherId],
    )
  )[0];
  if (!voucher) throw notFound('Voucher not found');
  if (!Object.values(BASE_TYPE).includes(voucher.baseType)) {
    throw badRequest(
      'Voucher ' + voucher.voucherNumber + ' is a ' + voucher.typeName + ' - open it from its own screen',
    );
  }
  const row = (await selectRows('SELECT * FROM AccVoucherEntry WHERE voucherId = ?', [voucher.id]))[0];
  const info = (await selectRows('SELECT desk FROM AccPurchaseInfo WHERE voucherId = ?', [voucher.id]))[0];
  // the screen the bill was made on; one of the earlier screen is told by its job: Trade with one, Non Trade without
  const ownScreen =
    [row && row.screen, info && info.desk].find((name) => PURCHASE_SCREENS[name]) ||
    (voucher.jobNo ? 'trade' : 'nontrade');
  const typed = row && row.screen === screen ? listOf(row.entries, null) : null;
  return { voucher, row, ownScreen, typed: typed && typed.header ? typed : null };
}

/** Modify: checked and posted again in place (it goes back for approval); branch, number and kind stay. */
export async function modifyPurchaseEntry(screenName, voucherId, body, userName) {
  const screen = screenOf(screenName);
  await ensurePurchaseInfoTable();
  await ensureVoucherEntryTable();
  const { voucher, typed, ownScreen } = await storedBill(screen, voucherId);
  if (ownScreen !== screen)
    throw badRequest('This bill belongs to ' + PURCHASE_SCREENS[ownScreen].title + ' - open it there');
  if (!typed)
    throw badRequest('This bill was made on the earlier screen - it can be printed or deleted here, not changed');
  const header = { ...((body && body.header) || {}) };
  if (voucher.branchCode) header.branchCode = voucher.branchCode;
  if (voucher.division) header.division = voucher.division;
  const bill = await prepared(screen, typed.kind, { ...body, header }, Number(voucherId));
  if (bill.kind === BILL && bill.header.partyLedgerId !== typed.header.partyLedgerId) {
    const credited = await selectRows(
      "SELECT TOP 1 voucherId FROM AccPurchaseInfo WHERE kind = 'cn' AND againstVoucherId = ?",
      [voucher.id],
    );
    if (credited.length) throw badRequest('A Credit Note exists against this invoice - the Party cannot be changed');
  }
  // only a credit note has a set-off of its own to write again; a bill sends none
  const changes = { ...voucherBodyOf(bill), jobNo: bill.posting.jobNo || '' };
  if (bill.kind === BILL) delete changes.allocations;
  await modifyVoucher(Number(voucherId), changes, userName, (transaction) =>
    writeBillRows(transaction, Number(voucherId), screen, bill, userName),
  );
}

/**
 * A saved bill as its screen shows it. `screen` in the answer is the purchase screen it belongs to: asked from another
 * one, only that is told (the page opens it there). A bill of the earlier screen has no typed boxes: it is only shown,
 * with the Dr / Cr lines it posted.
 */
export async function getPurchaseEntry(screenName, voucherId) {
  const screen = screenOf(screenName);
  await ensureVoucherEntryTable();
  await ensurePurchaseInfoTable();
  const { voucher, row, typed, ownScreen } = await storedBill(screen, voucherId);
  const postedLines = await selectRows(
    'SELECT d.*, l.name ledgerName, g.name groupName FROM VoucherDetails d JOIN AccountLedgers l ON l.id = d.ledgerId LEFT JOIN AccountGroups g ON g.id = l.groupId WHERE d.voucherId = ? ORDER BY d.id',
    [voucher.id],
  );
  const answer = {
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
    kind: voucher.baseType === BASE_TYPE[CREDIT_NOTE] ? CREDIT_NOTE : BILL,
    screen: ownScreen,
    postedLines,
  };
  if (!typed) return { ...answer, isFromEarlierScreen: true, header: null, lines: null };
  const header = { ...typed.header, branchCode: voucher.branchCode, division: voucher.division };
  return { ...answer, header, lines: typed.lines, enteredBy: row.enteredBy, modifiedBy: row.modifiedBy };
}

// a bill saved without its screen's name (the earlier screen) is listed by its job: Trade with one, Non Trade without
function screenCondition(screen) {
  const { isTrade, isRcm } = PURCHASE_SCREENS[screen];
  if (isRcm) return 'p.desk = ?';
  return `(p.desk = ? OR (coalesce(p.desk, '') = '' AND coalesce(v.jobNo, '') ${isTrade ? '<>' : '='} ''))`;
}

/** The bills and credit notes of a screen for its Search tab, latest first, at most 500, each with its party. */
export async function searchPurchaseEntries(screenName, query) {
  const screen = screenOf(screenName);
  await ensurePurchaseInfoTable();
  const filter = query || {};
  const where = [`t.baseType IN (${placeholders(Object.values(BASE_TYPE))})`, screenCondition(screen)];
  const values = [...Object.values(BASE_TYPE), screen];
  const add = (condition, ...added) => {
    where.push(condition);
    values.push(...added);
  };
  if (filter.from) add('v.date >= ?', filter.from);
  if (filter.to) add('v.date <= ?', filter.to);
  if (filter.billType === BILL || filter.billType === CREDIT_NOTE) add('t.baseType = ?', BASE_TYPE[filter.billType]);
  if (filter.status === 'Pending') add("coalesce(v.status, 'Pending') NOT IN ('Approved', 'Rejected', 'Returned')");
  else if (filter.status) add('v.status = ?', filter.status);
  if (Number(filter.ledgerId))
    add(
      'EXISTS (SELECT 1 FROM VoucherDetails d1 WHERE d1.voucherId = v.id AND d1.ledgerId = ?)',
      Number(filter.ledgerId),
    );
  if (['Dr', 'Cr'].includes(filter.dc) && Number(filter.dcAmount) > 0) {
    add(
      'EXISTS (SELECT 1 FROM VoucherDetails d2 WHERE d2.voucherId = v.id AND d2.dc = ? AND abs(d2.amount - ?) < 0.01)',
      filter.dc,
      Number(filter.dcAmount),
    );
  }
  if (filter.invoiceNo) add('(p.billNo LIKE ? OR v.refNo LIKE ?)', like(filter.invoiceNo), like(filter.invoiceNo));
  if (filter.vno) add('v.voucherNumber LIKE ?', like(filter.vno));
  const bills = await selectRows(
    `SELECT TOP ${LIST_LIMIT} v.id, v.voucherNumber, v.date, v.refNo, v.jobNo, v.narration, v.totalAmount, v.status, t.baseType, p.billNo, p.billDate, p.holdPayment
        FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId LEFT JOIN AccPurchaseInfo p ON p.voucherId = v.id
        WHERE ${where.join(' AND ')} ORDER BY v.date DESC, v.id DESC`,
    values,
  );
  if (!bills.length) return [];
  const ids = bills.map((bill) => bill.id);
  const lines = await selectRows(
    `SELECT d.voucherId, d.dc, d.amount, l.name ledgerName FROM VoucherDetails d JOIN AccountLedgers l ON l.id = d.ledgerId WHERE d.voucherId IN (${placeholders(ids)}) ORDER BY d.amount DESC`,
    ids,
  );
  return bills.map((bill) => {
    const isCreditNote = bill.baseType === BASE_TYPE[CREDIT_NOTE];
    // the party is the largest line on the vendor's side: Cr on a bill, Dr on a credit note
    const party = lines.find(
      (line) => Number(line.voucherId) === Number(bill.id) && line.dc === (isCreditNote ? 'Dr' : 'Cr'),
    );
    return {
      id: bill.id,
      voucherNumber: bill.voucherNumber,
      date: bill.date,
      kind: isCreditNote ? CREDIT_NOTE : BILL,
      invoiceNo: bill.billNo || bill.refNo,
      invoiceDate: bill.billDate,
      partyName: party ? party.ledgerName : '',
      amount: party ? party.amount : bill.totalAmount,
      status: bill.status || 'Pending',
      narration: bill.narration,
      isHeld: Number(bill.holdPayment) === 1,
    };
  });
}

/** Whether the party's Invoice No is already on another voucher: the words to show as the box is left, or nothing. */
export async function purchaseRepeats(screenName, query) {
  screenOf(screenName);
  await ensurePurchaseInfoTable();
  const header = {
    invoiceNo: String(query.invoiceNo || '').trim(),
    partyLedgerId: Number(query.partyLedgerId) || null,
  };
  const repeat = await voucherWithInvoiceNo(kindOf(query.kind), header, query.exceptId);
  return repeat ? { invoiceNo: repeatWords(repeat) } : {};
}
