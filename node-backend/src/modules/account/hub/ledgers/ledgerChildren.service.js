import { checkLedgerMaster } from '../../../../utils/common/ledgerGuard.js';
import { runSql, selectRows } from '../shared/hubQuery.service.js';
import { nowIso, todayIso } from '../shared/hubFormat.service.js';
import { ensureLedgerColumns } from '../shared/ledgerColumns.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { addressProblem, bankProblem, netOpeningOf, openingEntryOf } from './ledgerAccountRules.js';

const FLAG_FIELDS = ['isDefault', 'isSez', 'isGstExempt', 'isForeign'];
const NUMBER_FIELDS = ['amount', 'srNo', 'exRate', 'fcAmount'];
const UPPERCASE_FIELDS = ['gstin', 'ifsc', 'swift', 'tan'];
const isBlank = (value) => value === null || value === undefined || value === '';

// The lists of a ledger, as the Ledger Account screen keeps them: the Party Address window, the Beneficiary Bank
// Account window and the opening balance entries. `fields` are written on every save; `kept` are older columns
// that have no box on the screen and are written only when a request carries them.
const CHILD_LISTS = {
  addresses: {
    table: 'AccLedgerAddresses',
    fields: [
      'srNo',
      'address',
      'address2',
      'city',
      'state',
      'pinCode',
      'country',
      'phone',
      'fax1',
      'fax2',
      'email',
      'email2',
      'contactPerson',
      'tan',
      'mobile',
      'website',
      'unlocCode',
      'gstinType',
      'gstStateCode',
      'gstin',
      'isSez',
      'isGstExempt',
      'isDefault',
    ],
    kept: ['label'],
    numbered: 'srNo',
    repeatMessage: 'This Sr No is already in the list',
    problemOf: addressProblem,
  },
  banks: {
    table: 'AccLedgerBanks',
    fields: [
      'srNo',
      'isDefault',
      'ifsc',
      'accountType',
      'accountNo',
      'accountName',
      'vendorCode',
      'branch',
      'bankName',
      'bankCity',
      'email',
      'mailAddress',
    ],
    kept: ['swift'],
    numbered: 'srNo',
    repeatMessage: 'This Sr No is already in the list',
    problemOf: bankProblem,
  },
  openings: {
    table: 'AccLedgerOpenings',
    fields: ['docNo', 'docDate', 'dc', 'amount', 'isForeign', 'currency', 'exRate', 'fcAmount'],
    kept: ['dueDate', 'jobNo', 'remarks'],
    numbered: 'docNo',
    repeatMessage: 'This Document No is already in the list',
  },
};

async function childListOf(kind) {
  await ensureLedgerColumns();
  const list = CHILD_LISTS[kind];
  if (!list) throw notFound('Unknown list');
  return list;
}

function cleanChildValue(field, value) {
  if (FLAG_FIELDS.includes(field)) return value === true || Number(value) === 1 ? 1 : 0;
  if (NUMBER_FIELDS.includes(field)) return isBlank(value) ? null : Number(value) || 0;
  const text = value == null ? null : String(value).trim() || null;
  return UPPERCASE_FIELDS.includes(field) && text ? text.toUpperCase() : text;
}

/** The row to save: every box cleaned, a missing Sr No given the next one, then the window's own checks. */
async function cleanChildRow(kind, list, ledgerId, body, childId = 0) {
  const row = {};
  for (const field of list.fields) row[field] = cleanChildValue(field, body[field]);
  for (const field of list.kept) if (body[field] !== undefined) row[field] = cleanChildValue(field, body[field]);
  if (kind === 'openings') {
    const { problem, entry } = openingEntryOf(row, todayIso());
    if (problem) throw badRequest(problem);
    Object.assign(row, entry);
  } else {
    if (isBlank(row.srNo)) {
      const [last] = await selectRows(`SELECT MAX(srNo) lastNo FROM ${list.table} WHERE ledgerId = ?`, [ledgerId]);
      row.srNo = (Number(last && last.lastNo) || 0) + 1;
    }
    const problem = list.problemOf(row);
    if (problem) throw badRequest(problem);
  }
  const repeat = await selectRows(
    `SELECT id FROM ${list.table} WHERE ledgerId = ? AND ${list.numbered} = ? AND id <> ?`,
    [ledgerId, row[list.numbered], Number(childId) || 0],
  );
  if (repeat.length) throw badRequest(list.repeatMessage);
  // the GSTIN of the default address becomes the account's own: it may not be another party's
  if (kind === 'addresses' && row.isDefault && row.gstin && (row.gstinType || 'GSTIN') === 'GSTIN')
    await checkLedgerMaster({ id: ledgerId, gstin: row.gstin });
  return row;
}

// a new default address / bank account replaces the earlier default
async function clearDefault(list, ledgerId, row) {
  if (row.isDefault) await runSql(`UPDATE ${list.table} SET isDefault = 0 WHERE ledgerId = ?`, [ledgerId]);
}

// Bills, vouchers and reports read the address, GSTIN and bank of an account from the account itself, so the default
// row of each window is written there too; the net of the opening entries is the account's opening balance.
async function carryToLedger(kind, ledgerId, row) {
  if (kind === 'addresses' && row && row.isDefault) {
    const address = [row.address, row.address2, row.city].filter(Boolean).join(', ');
    await runSql(
      'UPDATE AccountLedgers SET address = ?, state = ?, pinCode = ?, country = ?, contactPerson = ?, phone = ?, email = ? WHERE id = ?',
      [address, row.state, row.pinCode, row.country, row.contactPerson, row.phone || row.mobile, row.email, ledgerId],
    );
    if (row.gstin && (row.gstinType || 'GSTIN') === 'GSTIN')
      await runSql('UPDATE AccountLedgers SET gstin = ?, isGstApplicable = 1 WHERE id = ?', [row.gstin, ledgerId]);
  }
  if (kind === 'banks' && row && row.isDefault) {
    await runSql('UPDATE AccountLedgers SET bankName = ?, bankAccount = ?, bankIfsc = ? WHERE id = ?', [
      row.bankName,
      row.accountNo,
      row.ifsc,
      ledgerId,
    ]);
  }
  if (kind === 'openings') {
    const entries = await selectRows('SELECT dc, amount FROM AccLedgerOpenings WHERE ledgerId = ?', [ledgerId]);
    const net = netOpeningOf(entries);
    await runSql('UPDATE AccountLedgers SET openingBalance = ?, balanceType = ? WHERE id = ?', [
      net.openingBalance,
      net.balanceType,
      ledgerId,
    ]);
  }
}

/** Adds one row or a list of rows; answers how many were added. */
export async function addLedgerChildren(ledgerId, kind, body) {
  const list = await childListOf(kind);
  const stamp = nowIso();
  const entries = Array.isArray(body) ? body : [body];
  for (const entry of entries) {
    const row = await cleanChildRow(kind, list, ledgerId, entry);
    await clearDefault(list, ledgerId, row);
    const keys = Object.keys(row);
    await runSql(
      `INSERT INTO ${list.table} (ledgerId, ${keys.join(',')}, createdAt, updatedAt) VALUES (?, ${keys.map(() => '?').join(',')}, ?, ?)`,
      [ledgerId, ...keys.map((key) => row[key]), stamp, stamp],
    );
    await carryToLedger(kind, ledgerId, row);
  }
  return entries.length;
}

export async function updateLedgerChild(ledgerId, kind, childId, body) {
  const list = await childListOf(kind);
  const row = await cleanChildRow(kind, list, ledgerId, body, childId);
  await clearDefault(list, ledgerId, row);
  const keys = Object.keys(row);
  await runSql(
    `UPDATE ${list.table} SET ${keys.map((key) => key + ' = ?').join(', ')}, updatedAt = ? WHERE id = ? AND ledgerId = ?`,
    [...keys.map((key) => row[key]), nowIso(), childId, ledgerId],
  );
  await carryToLedger(kind, ledgerId, row);
}

export async function deleteLedgerChild(ledgerId, kind, childId) {
  const list = await childListOf(kind);
  await runSql(`DELETE FROM ${list.table} WHERE id = ? AND ledgerId = ?`, [childId, ledgerId]);
  await carryToLedger(kind, ledgerId, null);
}
