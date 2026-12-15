import { selectRows, selectRowsOrEmpty, sqlPlaceholders } from '../shared/hubQuery.service.js';
import { groupIdsNamed, loadGroupTree } from '../shared/groupTree.service.js';
import { badRequest } from '../shared/hubHttp.js';
import {
  MAX_ROWS,
  approvalQueryProblem,
  approvalRowOf,
  baseTypesOf,
  cleanApprovalQuery,
  isNumberSearch,
  isOfSubType,
  isPurchaseSubType,
} from './approvalSystemRules.js';

// Approval System laid out as on iCAFFE: Search lists the vouchers of one Voucher Sub Type with their approval
// status. Approve and Reject themselves go through the voucher's own status call (POST /vouchers/update-status/:id),
// which keeps the approval limit of the user, the closed month and the audit trail - nothing is written here.

const BATCH = 500;
// the vouchers looked at before the sub type is told (the list itself shows MAX_ROWS)
const CANDIDATE_LIMIT = 5000;

const inBatches = async (values, read) => {
  const found = [];
  for (let start = 0; start < values.length; start += BATCH)
    found.push(...(await read(values.slice(start, start + BATCH))));
  return found;
};
// an account group nobody has made yet matches no line
const idList = (ids) => (ids.length ? sqlPlaceholders(ids) : 'NULL');

async function moneyGroups() {
  const tree = await loadGroupTree();
  const under = (...names) => [...tree.descendants(names.flatMap((name) => groupIdsNamed(tree.groups, name)))];
  return {
    bank: under('bank accounts', 'bank od a/c'),
    cash: under('cash-in-hand'),
    party: new Set(under('sundry creditors', 'sundry debtors')),
  };
}

const lineCount = (side, ids) => `sum(CASE WHEN d.dc = '${side}' AND l.groupId IN (${idList(ids)}) THEN 1 ELSE 0 END)`;

/** Search: the vouchers of the Voucher Sub Type asked for, whatever their status, oldest first. */
export async function searchApprovalVouchers(rawQuery) {
  const query = cleanApprovalQuery(rawQuery);
  const problem = approvalQueryProblem(query);
  if (problem) throw badRequest(problem);
  const groups = await moneyGroups();
  const bases = baseTypesOf(query.subType);

  const filters = [`t.baseType IN (${sqlPlaceholders(bases)})`];
  const values = [...bases];
  const add = (condition, ...more) => {
    filters.push(condition);
    values.push(...more);
  };
  if (query.voucherNo) add('upper(v.voucherNumber) LIKE ?', '%' + query.voucherNo + '%');
  if (query.docketNo) add('upper(v.jobNo) LIKE ?', '%' + query.docketNo + '%');
  if (!isNumberSearch(query)) {
    if (query.from) add('v.date >= ?', query.from);
    if (query.to) add('v.date <= ?', query.to);
    if (query.branchCode) add('upper(v.branchCode) = ?', query.branchCode);
    if (query.division) add('upper(v.division) = ?', query.division);
  }
  // where the money of each voucher went; the group ids come before the filters in the statement
  const counted = await selectRows(
    `SELECT v.id, t.baseType, ${lineCount('Dr', groups.bank)} drBank, ${lineCount('Cr', groups.bank)} crBank,
            ${lineCount('Dr', groups.cash)} drCash, ${lineCount('Cr', groups.cash)} crCash
       FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId JOIN VoucherDetails d ON d.voucherId = v.id
       JOIN AccountLedgers l ON l.id = d.ledgerId
      WHERE ${filters.join(' AND ')} GROUP BY v.id, t.baseType ORDER BY v.id`,
    [...groups.bank, ...groups.bank, ...groups.cash, ...groups.cash, ...values],
  );
  const candidates = counted.slice(0, CANDIDATE_LIMIT);
  const ids = candidates.map((voucher) => voucher.id);
  if (!ids.length) return { rows: [], count: 0 };

  const heads = await inBatches(ids, (batch) =>
    selectRows(
      `SELECT v.id, v.voucherNumber, v.date, v.status, v.jobNo, v.refNo, v.createdByName, v.createdAt, v.updatedAt, v.rejectionReason
         FROM Vouchers v WHERE v.id IN (${sqlPlaceholders(batch)})`,
      batch,
    ),
  );
  const headOf = new Map(heads.map((head) => [head.id, head]));
  // the purchase screen of a vendor bill (a database without the purchase screens has no such table yet)
  const infos = isPurchaseSubType(query.subType)
    ? await inBatches(ids, (batch) =>
        selectRowsOrEmpty(
          `SELECT voucherId, kind, desk, billNo FROM AccPurchaseInfo WHERE voucherId IN (${sqlPlaceholders(batch)})`,
          batch,
        ),
      )
    : [];
  const infoOf = new Map(infos.map((info) => [info.voucherId, info]));

  const vouchers = candidates
    .filter((voucher) => headOf.has(voucher.id))
    .map((voucher) => ({ ...voucher, ...headOf.get(voucher.id), ...(infoOf.get(voucher.id) || {}), id: voucher.id }))
    .filter((voucher) => isOfSubType(voucher, query.subType))
    .sort((first, second) => String(first.date).localeCompare(String(second.date)) || first.id - second.id);
  const shown = vouchers.slice(0, MAX_ROWS);
  const shownIds = shown.map((voucher) => voucher.id);

  const lines = await inBatches(shownIds, (batch) =>
    selectRows(
      `SELECT d.voucherId, d.dc, d.amount, l.name, l.groupId, l.bankAccount, l.bankIfsc
         FROM VoucherDetails d JOIN AccountLedgers l ON l.id = d.ledgerId WHERE d.voucherId IN (${sqlPlaceholders(batch)}) ORDER BY d.id`,
      batch,
    ),
  );
  const money = new Set([...groups.bank, ...groups.cash]);
  // the account a voucher is about: its debtor or creditor when it has one, else its largest other line
  const weightOf = (line) => (groups.party.has(line.groupId) ? 1e15 : 0) + Number(line.amount);
  const mainLineOf = new Map();
  for (const line of lines) {
    if (money.has(line.groupId)) continue;
    const best = mainLineOf.get(line.voucherId);
    if (!best || weightOf(line) > weightOf(best)) mainLineOf.set(line.voucherId, line);
  }
  const entries = await inBatches(shownIds, (batch) =>
    selectRowsOrEmpty(
      `SELECT voucherId, verifiedBy, enteredBy, modifiedBy FROM AccVoucherEntry WHERE voucherId IN (${sqlPlaceholders(batch)})`,
      batch,
    ),
  );
  const entryOf = new Map(entries.map((entry) => [entry.voucherId, entry]));
  return {
    rows: shown.map((voucher) => approvalRowOf(voucher, mainLineOf.get(voucher.id), entryOf.get(voucher.id))),
    count: vouchers.length,
  };
}
