import { QueryTypes } from 'sequelize';
import { sequelize } from '../../../../config/database.js';
import { VALID_VOUCHER, runSql, selectRows, sqlPlaceholders } from '../shared/hubQuery.service.js';
import { nowIso, round2 } from '../shared/hubFormat.service.js';
import { groupIdsNamed, loadGroupTree } from '../shared/groupTree.service.js';
import { ensureTdsChallanTables } from '../shared/hubTables.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import {
  MAX_ROWS,
  challanAmountProblem,
  challanBoxProblem,
  challanTotals,
  cleanChallan,
  cleanDeductionQuery,
  cleanSubmittedQuery,
  cleanVoucherQuery,
  deductionKey,
  deductionQueryProblem,
  deductionRowOf,
  keepsDeduction,
  paymentVoucherOf,
  submittedQueryProblem,
  voucherQueryProblem,
} from './tdsChallanRules.js';

// TDS Payable Updation laid out as on iCAFFE. Query finds the TDS payment vouchers; one is picked, its challan boxes
// are filled, Search lists the deductions, and Save keeps the challan with the deductions ticked.
//
// Two tables of their own, made at the first Save: AccTdsChallanHeads has the challan boxes of a payment voucher,
// AccTdsChallanLines what that challan adjusted of each deduction. A deduction is a voucher and the TDS account it
// credited - not a voucher line, because a voucher that is modified gets new lines.

const VOUCHER_LIMIT = 500;
const BATCH = 500;
const PAID = "coalesce(pv.status, '') <> 'Rejected'";
const DEDUCTED = "coalesce(dv.status, '') <> 'Rejected'";

// The challan lines count for every branch: what another branch's challan adjusted of a deduction is taken off its
// balance also while the request is limited to the branch of the top bar.
const everyBranch = (sql, replacements, transaction) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT, __noScope: true, transaction });

// Before the first Save there is no challan table: a read then finds nothing. Only that case is forgiven - any other
// failure is passed on, so a balance is never worked out as if nothing had been adjusted.
async function orNoneYet(read) {
  try {
    return await read();
  } catch (error) {
    if (/invalid object name|no such table/i.test(String(error && error.message))) return [];
    throw error;
  }
}

const inBatches = async (values, read) => {
  const found = [];
  for (let start = 0; start < values.length; start += BATCH)
    found.push(...(await read(values.slice(start, start + BATCH))));
  return found;
};

async function accountSets() {
  const tree = await loadGroupTree();
  const under = (...names) => new Set(tree.descendants(names.flatMap((name) => groupIdsNamed(tree.groups, name))));
  return {
    taxGroups: under('duties & taxes', 'current liabilities'),
    bankGroups: under('bank accounts', 'bank od a/c', 'cash-in-hand'),
    partyGroups: under('sundry creditors', 'sundry debtors'),
  };
}

/** TDS Account: the TDS ledgers under Duties & Taxes / Current Liabilities (TDS receivable is not one). */
export async function tdsAccounts(sets) {
  const { taxGroups } = sets || (await accountSets());
  if (!taxGroups.size) return [];
  return selectRows(
    `SELECT id, name FROM AccountLedgers WHERE groupId IN (${sqlPlaceholders([...taxGroups])})
        AND lower(name) LIKE '%tds%' AND lower(name) NOT LIKE '%receivable%' ORDER BY name`,
    [...taxGroups],
  );
}

// ---- the challan lines

// the lines whose payment voucher and deduction voucher both still stand
const liveLines = (where, values, transaction) =>
  everyBranch(
    `SELECT c.paymentVoucherId, c.deductionVoucherId, c.tdsLedgerId, c.adjustedAmount, c.effectiveDate
       FROM AccTdsChallanLines c JOIN Vouchers pv ON pv.id = c.paymentVoucherId JOIN Vouchers dv ON dv.id = c.deductionVoucherId
      WHERE ${PAID} AND ${DEDUCTED} AND ${where}`,
    values,
    transaction,
  );

const linesOfPayments = (paymentIds, transaction) =>
  inBatches(paymentIds, (batch) => liveLines(`c.paymentVoucherId IN (${sqlPlaceholders(batch)})`, batch, transaction));
const linesOnDeductions = (voucherIds, transaction) =>
  inBatches(voucherIds, (batch) =>
    liveLines(`c.deductionVoucherId IN (${sqlPlaceholders(batch)})`, batch, transaction),
  );

// ---- step 1: the TDS payment vouchers

async function paymentVouchers(where, values, sets, read = selectRows) {
  const tdsIds = (await tdsAccounts(sets)).map((account) => account.id);
  if (!tdsIds.length) return [];
  const lines = await read(
    `SELECT v.id voucherId, v.voucherNumber, v.date, d.ledgerId, d.dc, d.amount, l.name, l.groupId
       FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId JOIN AccountLedgers l ON l.id = d.ledgerId
      WHERE ${VALID_VOUCHER} AND ${where}
        AND v.id IN (SELECT t.voucherId FROM VoucherDetails t WHERE t.dc = 'Dr' AND t.ledgerId IN (${sqlPlaceholders(tdsIds)}))
      ORDER BY v.date, v.id, d.id`,
    [...values, ...tdsIds],
  );
  const byVoucher = new Map();
  for (const line of lines) {
    if (!byVoucher.has(line.voucherId)) byVoucher.set(line.voucherId, []);
    byVoucher.get(line.voucherId).push(line);
  }
  const tdsSet = new Set(tdsIds);
  return [...byVoucher.values()].map((own) => paymentVoucherOf(own, tdsSet, sets.bankGroups)).filter(Boolean);
}

const adjustedByPayment = (lines) => {
  const sums = new Map();
  for (const line of lines)
    sums.set(line.paymentVoucherId, round2((sums.get(line.paymentVoucherId) || 0) + Number(line.adjustedAmount)));
  return sums;
};

/** Query: the TDS payment vouchers of the period, of one bank and voucher number when given. */
export async function searchPaymentVouchers(rawQuery) {
  const query = cleanVoucherQuery(rawQuery);
  const problem = voucherQueryProblem(query);
  if (problem) throw badRequest(problem);
  const sets = await accountSets();
  const filters = ['v.date >= ?', 'v.date <= ?'];
  const values = [query.from, query.to];
  if (query.voucherNo) {
    filters.push('v.voucherNumber LIKE ?');
    values.push('%' + query.voucherNo + '%');
  }
  let vouchers = await paymentVouchers(filters.join(' AND '), values, sets);
  if (query.bankLedgerId) vouchers = vouchers.filter((voucher) => voucher.bankLedgerId === query.bankLedgerId);
  const count = vouchers.length;
  vouchers = vouchers.slice(0, VOUCHER_LIMIT);
  const lines = await orNoneYet(() => linesOfPayments(vouchers.map((voucher) => voucher.voucherId)));
  const adjusted = adjustedByPayment(lines);
  return {
    rows: vouchers.map((voucher) => ({
      ...voucher,
      ...challanTotals(voucher.tdsAmount, adjusted.get(voucher.voucherId) || 0),
    })),
    count,
  };
}

// ---- the deductions

const DEDUCTION_COLUMNS = `d.voucherId, d.ledgerId tdsLedgerId, l.name tdsLedgerName, v.voucherNumber, v.date voucherDate,
       sum(CASE WHEN d.dc = 'Cr' THEN d.amount ELSE -d.amount END) amount`;
const DEDUCTION_TABLES =
  'FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId JOIN AccountLedgers l ON l.id = d.ledgerId';
const DEDUCTION_GROUPS = 'GROUP BY d.voucherId, d.ledgerId, l.name, v.voucherNumber, v.date';

// the party of each voucher: its debtor or creditor line (the largest), else its largest line that is neither TDS nor
// bank or cash
async function partyNames(voucherIds, tdsIds, sets) {
  const names = new Map();
  const lines = await inBatches(voucherIds, (batch) =>
    selectRows(
      `SELECT d.voucherId, d.amount, l.id ledgerId, l.name, l.groupId FROM VoucherDetails d JOIN AccountLedgers l ON l.id = d.ledgerId
        WHERE d.voucherId IN (${sqlPlaceholders(batch)})`,
      batch,
    ),
  );
  const best = new Map();
  for (const line of lines) {
    if (tdsIds.has(line.ledgerId) || sets.bankGroups.has(line.groupId)) continue;
    const rank = (sets.partyGroups.has(line.groupId) ? 1e15 : 0) + Number(line.amount);
    if (!best.has(line.voucherId) || rank > best.get(line.voucherId)) {
      best.set(line.voucherId, rank);
      names.set(line.voucherId, line.name);
    }
  }
  return names;
}

// the grid lines of these deductions for one payment voucher (none: a search before a voucher is picked)
async function deductionRows(deductions, paymentVoucherId, tdsIds, sets, lines) {
  const voucherIds = [...new Set(deductions.map((deduction) => deduction.voucherId))];
  const names = await partyNames(voucherIds, tdsIds, sets);
  const elsewhere = new Map();
  const own = new Map();
  for (const line of lines) {
    const key = deductionKey(line.deductionVoucherId, line.tdsLedgerId);
    if (paymentVoucherId && line.paymentVoucherId === paymentVoucherId) own.set(key, line);
    else elsewhere.set(key, round2((elsewhere.get(key) || 0) + Number(line.adjustedAmount)));
  }
  return deductions.map((deduction) => {
    const key = deductionKey(deduction.voucherId, deduction.tdsLedgerId);
    return deductionRowOf(
      { ...deduction, partyName: names.get(deduction.voucherId) },
      elsewhere.get(key) || 0,
      own.get(key),
    );
  });
}

/** Search: the deductions of the TDS accounts picked in the period, with what the challan in hand holds of them. */
export async function searchDeductions(rawQuery) {
  const query = cleanDeductionQuery(rawQuery);
  const problem = deductionQueryProblem(query);
  if (problem) throw badRequest(problem);
  const sets = await accountSets();
  const known = new Set((await tdsAccounts(sets)).map((account) => account.id));
  const tdsIds = query.tdsLedgerIds.filter((id) => known.has(id));
  if (!tdsIds.length) throw badRequest('Please select TDS Account.');

  const filters = [`d.ledgerId IN (${sqlPlaceholders(tdsIds)})`, 'v.date >= ?', 'v.date <= ?'];
  const values = [...tdsIds, query.from, query.to];
  if (query.branchCode) {
    filters.push('upper(v.branchCode) = ?');
    values.push(query.branchCode);
  }
  if (query.division) {
    filters.push('upper(v.division) = ?');
    values.push(query.division);
  }
  if (query.partyLedgerId) {
    filters.push('v.id IN (SELECT p.voucherId FROM VoucherDetails p WHERE p.ledgerId = ?)');
    values.push(query.partyLedgerId);
  }
  const found = await selectRows(
    `SELECT ${DEDUCTION_COLUMNS} ${DEDUCTION_TABLES} WHERE ${VALID_VOUCHER} AND ${filters.join(' AND ')}
      ${DEDUCTION_GROUPS} ORDER BY v.date, d.voucherId, d.ledgerId`,
    values,
  );
  const lines = await orNoneYet(() => linesOnDeductions([...new Set(found.map((deduction) => deduction.voucherId))]));
  const all = (await deductionRows(found, query.paymentVoucherId, new Set(known), sets, lines)).filter(keepsDeduction);
  return { rows: all.slice(0, MAX_ROWS), count: all.length };
}

// the deductions a challan holds, whichever branch they are of
async function heldRows(paymentVoucherId, sets, transaction) {
  const lines = await linesOfPayments([paymentVoucherId], transaction);
  if (!lines.length) return [];
  const voucherIds = [...new Set(lines.map((line) => line.deductionVoucherId))];
  const held = new Set(lines.map((line) => deductionKey(line.deductionVoucherId, line.tdsLedgerId)));
  const deductions = await inBatches(voucherIds, (batch) =>
    everyBranch(
      `SELECT ${DEDUCTION_COLUMNS} ${DEDUCTION_TABLES} WHERE ${VALID_VOUCHER} AND d.voucherId IN (${sqlPlaceholders(batch)})
        ${DEDUCTION_GROUPS} ORDER BY v.date, d.voucherId, d.ledgerId`,
      batch,
      transaction,
    ),
  );
  const tdsIds = new Set((await tdsAccounts(sets)).map((account) => account.id));
  const every = await linesOnDeductions(voucherIds, transaction);
  const mine = deductions.filter((deduction) => held.has(deductionKey(deduction.voucherId, deduction.tdsLedgerId)));
  return deductionRows(mine, paymentVoucherId, tdsIds, sets, every);
}

const BLANK_CHALLAN = {
  challanNo: '',
  challanDate: '',
  bankBranch: '',
  bankChallanNo: '',
  instrument: '',
  bsrCode: '',
  interest: 0,
  penalty: 0,
};

const challanBoxes = (head) =>
  Object.fromEntries(Object.keys(BLANK_CHALLAN).map((key) => [key, (head && head[key]) ?? BLANK_CHALLAN[key]]));

/** A payment voucher picked in the Query list: its challan boxes as saved and the deductions it holds. */
export async function challanOf(paymentVoucherId) {
  const id = Number(paymentVoucherId);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Select the TDS payment voucher first (Query)');
  const sets = await accountSets();
  const [voucher] = await paymentVouchers('v.id = ?', [id], sets);
  if (!voucher) throw notFound('The TDS payment voucher was not found - Query again');
  const heads = await orNoneYet(() => selectRows('SELECT * FROM AccTdsChallanHeads WHERE paymentVoucherId = ?', [id]));
  const rows = await orNoneYet(() => heldRows(id, sets));
  const adjusted = rows.reduce((sum, row) => sum + row.adjusted, 0);
  return {
    voucher,
    challan: challanBoxes(heads[0]),
    rows,
    tdsLedgerIds: [...new Set(rows.map((row) => row.tdsLedgerId))],
    ...challanTotals(voucher.tdsAmount, adjusted),
  };
}

// ---- Save and Delete

/** Save: the challan boxes of the payment voucher and the deductions ticked, each with its Adj. Amount. */
export async function saveChallan(body, userName) {
  const challan = cleanChallan(body);
  const boxProblem = challanBoxProblem(challan);
  if (boxProblem) throw badRequest(boxProblem);
  await ensureTdsChallanTables();
  const sets = await accountSets();
  const tdsIds = new Set((await tdsAccounts(sets)).map((account) => account.id));
  return sequelize.transaction(async (transaction) => {
    const read = (sql, values) => everyBranch(sql, values, transaction);
    const [voucher] = await paymentVouchers('v.id = ?', [challan.paymentVoucherId], sets, read);
    if (!voucher) throw notFound('The TDS payment voucher was not found - Query again');

    const voucherIds = [...new Set(challan.lines.map((line) => line.voucherId))];
    const found = await inBatches(voucherIds, (batch) =>
      read(
        `SELECT ${DEDUCTION_COLUMNS} ${DEDUCTION_TABLES} WHERE ${VALID_VOUCHER} AND d.voucherId IN (${sqlPlaceholders(batch)})
          ${DEDUCTION_GROUPS}`,
        batch,
      ),
    );
    const deductions = found.filter((deduction) => tdsIds.has(deduction.tdsLedgerId) && Number(deduction.amount) > 0);
    const others = await linesOnDeductions(voucherIds, transaction);
    const rows = new Map(
      (await deductionRows(deductions, voucher.voucherId, tdsIds, sets, others)).map((row) => [row.key, row]),
    );
    const inThisSave = new Set(challan.lines.map((line) => deductionKey(line.voucherId, line.tdsLedgerId)));
    const heldByOthers = (await linesOfPayments([voucher.voucherId], transaction))
      .filter((line) => !inThisSave.has(deductionKey(line.deductionVoucherId, line.tdsLedgerId)))
      .reduce((sum, line) => sum + Number(line.adjustedAmount), 0);
    const amountProblem = challanAmountProblem(challan, { rows, tdsAmount: voucher.tdsAmount, heldByOthers });
    if (amountProblem) throw badRequest(amountProblem);

    const stamp = nowIso();
    const boxes = [
      challan.challanNo,
      challan.challanDate,
      challan.bankBranch,
      challan.bankChallanNo,
      challan.instrument,
      challan.bsrCode,
      challan.interest,
      challan.penalty,
    ];
    const heads = await selectRows(
      'SELECT id FROM AccTdsChallanHeads WHERE paymentVoucherId = ?',
      [voucher.voucherId],
      transaction,
    );
    if (heads.length) {
      await runSql(
        `UPDATE AccTdsChallanHeads SET challanNo = ?, challanDate = ?, bankBranch = ?, bankChallanNo = ?, instrument = ?, bsrCode = ?,
                interest = ?, penalty = ?, modifiedBy = ?, updatedAt = ? WHERE paymentVoucherId = ?`,
        [...boxes, userName, stamp, voucher.voucherId],
        transaction,
      );
    } else {
      await runSql(
        `INSERT INTO AccTdsChallanHeads (paymentVoucherId, challanNo, challanDate, bankBranch, bankChallanNo, instrument, bsrCode,
                interest, penalty, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [voucher.voucherId, ...boxes, userName, stamp, stamp],
        transaction,
      );
    }
    for (const line of challan.lines) {
      await runSql(
        'DELETE FROM AccTdsChallanLines WHERE paymentVoucherId = ? AND deductionVoucherId = ? AND tdsLedgerId = ?',
        [voucher.voucherId, line.voucherId, line.tdsLedgerId],
        transaction,
      );
      await runSql(
        `INSERT INTO AccTdsChallanLines (paymentVoucherId, deductionVoucherId, tdsLedgerId, adjustedAmount, effectiveDate, enteredBy,
                createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?)`,
        [
          voucher.voucherId,
          line.voucherId,
          line.tdsLedgerId,
          line.adjusted,
          line.effectiveDate || null,
          userName,
          stamp,
          stamp,
        ],
        transaction,
      );
    }
    const adjusted = heldByOthers + challan.lines.reduce((sum, line) => sum + line.adjusted, 0);
    return { saved: challan.lines.length, ...challanTotals(voucher.tdsAmount, adjusted) };
  });
}

/** Delete of one saved line: the deduction is free again for this or another challan. */
export async function deleteChallanLine(paymentVoucherId, voucherId, tdsLedgerId) {
  const ids = [paymentVoucherId, voucherId, tdsLedgerId].map(Number);
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) throw badRequest('No Voucher Selected.');
  await ensureTdsChallanTables();
  const held = await selectRows(
    'SELECT id FROM AccTdsChallanLines WHERE paymentVoucherId = ? AND deductionVoucherId = ? AND tdsLedgerId = ?',
    ids,
  );
  if (!held.length) throw notFound('This record is not saved in the challan');
  await runSql(
    'DELETE FROM AccTdsChallanLines WHERE paymentVoucherId = ? AND deductionVoucherId = ? AND tdsLedgerId = ?',
    ids,
  );
  return { deleted: held.length };
}

// ---- Print

/** The deductions of a period (a quarter of a year) that a challan has paid, with that challan - for the TDS return. */
export async function submittedDeductions(rawQuery) {
  const query = cleanSubmittedQuery(rawQuery);
  const problem = submittedQueryProblem(query);
  if (problem) throw badRequest(problem);
  const sets = await accountSets();
  const lines = await orNoneYet(() =>
    everyBranch(
      `SELECT c.paymentVoucherId, c.deductionVoucherId, c.adjustedAmount, dv.voucherNumber, dv.date voucherDate,
              pv.voucherNumber paymentNo, pv.date paymentDate, l.name tdsLedgerName
         FROM AccTdsChallanLines c JOIN Vouchers pv ON pv.id = c.paymentVoucherId JOIN Vouchers dv ON dv.id = c.deductionVoucherId
         JOIN AccountLedgers l ON l.id = c.tdsLedgerId
        WHERE ${PAID} AND ${DEDUCTED} AND dv.date >= ? AND dv.date <= ? ORDER BY dv.date, dv.id, c.id`,
      [query.from, query.to],
    ),
  );
  const paymentIds = [...new Set(lines.map((line) => line.paymentVoucherId))];
  const heads = await orNoneYet(() =>
    inBatches(paymentIds, (batch) =>
      selectRows(`SELECT * FROM AccTdsChallanHeads WHERE paymentVoucherId IN (${sqlPlaceholders(batch)})`, batch),
    ),
  );
  const headOf = new Map(heads.map((head) => [head.paymentVoucherId, head]));
  const tdsIds = new Set((await tdsAccounts(sets)).map((account) => account.id));
  const names = await partyNames([...new Set(lines.map((line) => line.deductionVoucherId))], tdsIds, sets);
  const day = (value) => String(value || '').slice(0, 10);
  const rows = lines.map((line) => {
    const head = headOf.get(line.paymentVoucherId) || {};
    return {
      partyName: names.get(line.deductionVoucherId) || '',
      voucherNumber: line.voucherNumber,
      voucherDate: day(line.voucherDate),
      tdsLedgerName: line.tdsLedgerName,
      adjusted: round2(line.adjustedAmount),
      challanNo: head.challanNo || '',
      challanDate: day(head.challanDate),
      bsrCode: head.bsrCode || '',
      bankChallanNo: head.bankChallanNo || '',
      paymentNo: line.paymentNo,
      paymentDate: day(line.paymentDate),
    };
  });
  return {
    from: query.from,
    to: query.to,
    rows,
    total: round2(rows.reduce((sum, row) => sum + row.adjusted, 0)),
    interest: round2(heads.reduce((sum, head) => sum + (Number(head.interest) || 0), 0)),
    penalty: round2(heads.reduce((sum, head) => sum + (Number(head.penalty) || 0), 0)),
  };
}
