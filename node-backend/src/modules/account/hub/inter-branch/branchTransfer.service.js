import { QueryTypes } from 'sequelize';
import { sequelize } from '../../../../config/database.js';
import { current as currentScope } from '../../../../middlewares/branchScope.middleware.js';
import { runSql, selectRows, selectRowsOrEmpty, sqlPlaceholders } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { ensureInterBranchTable } from '../shared/hubTables.service.js';
import { voucherSnapshot, writeVoucherAudit } from '../shared/voucherAudit.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { isMonthClosed } from '../month-closing/monthClosing.service.js';
import { branchLedgerId, postBranchVoucher } from './branchVoucher.service.js';
import {
  ACCEPTED,
  KINDS,
  WAITING,
  acceptBoxesOf,
  acceptLinesOf,
  acceptProblem,
  boxesOf,
  cleanAccept,
  cleanLines,
  cleanRaise,
  isoDateOf,
  linesOfJson,
  mirrorLines,
  raiseBoxesOf,
  raiseLinesOf,
  raiseProblem,
  transferViewOf,
} from './branchTransferRules.js';

// Inter Branch Transfer laid out as iCAFFE's Raise and Accept pages: money (bank, cash) and balances (journal, with
// lines of accounts). The raising branch's voucher posts at once against "BRANCH A/C - <to>"; the receiving branch
// accepts the transfer with a voucher of its own against "BRANCH A/C - <from>". Either voucher can be modified or
// deleted from its own page: a Raise only while it waits to be accepted, and deleting an Accept leaves the transfer
// waiting again. The transfers are the rows of AccInterBranch, the same table the older Inter Branch screen kept; a
// transfer that screen returned stays as it is.

// a transfer of money is a Contra voucher on each side, a transfer of balances a Journal voucher
const baseOf = (kind) => (KINDS[kind].hasLines ? 'Journal' : 'Contra');

// a transfer is seen from both of its branches: this read gives the numbers of its two vouchers also while the
// request is limited to the branch of the top bar
const selectEveryBranch = (sql, replacements = []) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT, __noScope: true });

const kindOf = (value) => {
  if (KINDS[String(value || '')]) return String(value);
  throw badRequest('Choose Bank, Cash or Journal');
};

// the branches the user works in; null = every branch
const myBranches = () => {
  const scope = currentScope();
  return scope && scope.list ? scope.list.map((code) => String(code).toUpperCase()) : null;
};
function assertMyBranch(branchCode) {
  const branches = myBranches();
  if (branches && !branches.includes(String(branchCode).toUpperCase())) {
    throw badRequest('You do not have access to branch ' + branchCode);
  }
}

async function assertMonthsOpen(...dates) {
  for (const month of new Set(dates.filter(Boolean).map((date) => String(date).slice(0, 7)))) {
    if (await isMonthClosed(month + '-01')) throw badRequest('Month ' + month + ' is closed (Month Closing)');
  }
}

async function assertAccounts(ledgerIds) {
  const ids = [...new Set(ledgerIds)];
  const known = ids.length
    ? await selectRows(`SELECT id FROM AccountLedgers WHERE id IN (${sqlPlaceholders(ids)})`, ids)
    : [];
  if (!ids.length || known.length !== ids.length) throw badRequest('Please select an Account Name.');
}

async function assertBranchKnown(branchCode) {
  const branches = await selectRowsOrEmpty(
    "SELECT branchCode FROM CompanyBranches WHERE coalesce(status, 'Active') = 'Active'",
  );
  const isKnown = branches.some((branch) => String(branch.branchCode || '').toUpperCase() === branchCode);
  if (branches.length && !isKnown) throw badRequest('Please select an Transfer To Branch / Division');
}

// ---- reading

// transfers as the pages show them; a database where none was ever raised has no table of them yet
async function viewsOf(whereSql, replacements) {
  const transfers = await selectRowsOrEmpty(
    `SELECT i.* FROM AccInterBranch i WHERE ${whereSql} ORDER BY i.date DESC, i.id DESC`,
    replacements,
  );
  if (!transfers.length) return [];
  const idsOf = (keys) => [...new Set(transfers.flatMap((row) => keys.map((key) => Number(row[key]))).filter(Boolean))];
  // the accounts a transfer names: its own, and those of the lines of a journal transfer
  const lineLedgerIds = transfers.flatMap((row) =>
    [...cleanLines(boxesOf(row.raiseBoxes).lines), ...linesOfJson(row.toLines)].map((line) => line.ledgerId),
  );
  const ledgerIds = [...new Set([...idsOf(['fromLedgerId', 'toLedgerId']), ...lineLedgerIds])];
  const voucherIds = idsOf(['raiseVoucherId', 'acceptVoucherId']);
  const ledgers = ledgerIds.length
    ? await selectRows(`SELECT id, name FROM AccountLedgers WHERE id IN (${sqlPlaceholders(ledgerIds)})`, ledgerIds)
    : [];
  const vouchers = voucherIds.length
    ? await selectEveryBranch(
        `SELECT v.id, v.voucherNumber FROM Vouchers v WHERE v.id IN (${sqlPlaceholders(voucherIds)})`,
        voucherIds,
      )
    : [];
  const names = {
    ledgers: new Map(ledgers.map((ledger) => [ledger.id, ledger.name])),
    vouchers: new Map(vouchers.map((voucher) => [voucher.id, voucher.voucherNumber])),
  };
  return transfers.map((transfer) => transferViewOf(transfer, names));
}

// "column IN (the user's branches)", or nothing asked when the user works in every branch
function branchFilter(column) {
  const branches = myBranches();
  if (!branches) return { sql: '1 = 1', values: [] };
  if (!branches.length) return { sql: '1 = 0', values: [] };
  return { sql: `${column} IN (${sqlPlaceholders(branches)})`, values: branches };
}

const inDates = (day, query) => {
  const from = isoDateOf(query.from);
  const to = isoDateOf(query.to);
  return (!from || day >= from) && (!to || day <= to);
};

/** Search of the Raise page: the transfers of a kind raised by the user's branches, between the two dates. */
export async function listRaised(query) {
  const kind = kindOf(query.kind);
  const mine = branchFilter('i.fromBranch');
  const views = await viewsOf(`i.type = ? AND ${mine.sql}`, [kind, ...mine.values]);
  return views.filter((view) => inDates(view.raise.date, query));
}

/** The pending grid of the Accept page: transfers of a kind raised to the user's branches and not accepted yet. */
export async function listPending(query) {
  const kind = kindOf(query.kind);
  const mine = branchFilter('i.toBranch');
  return viewsOf(`i.type = ? AND i.status = ? AND ${mine.sql}`, [kind, WAITING, ...mine.values]);
}

/** Search of the Accept page: the transfers of a kind the user's branches accepted, between the two dates. */
export async function listAccepted(query) {
  const kind = kindOf(query.kind);
  const mine = branchFilter('i.toBranch');
  const views = await viewsOf(`i.type = ? AND i.status = ? AND ${mine.sql}`, [kind, ACCEPTED, ...mine.values]);
  return views.filter((view) => inDates(view.accept.date, query));
}

// ---- writing

async function transferOf(transferId, kind) {
  const transfer = (await selectRows('SELECT * FROM AccInterBranch WHERE id = ?', [Number(transferId) || 0]))[0];
  if (!transfer || transfer.type !== kind) throw notFound('Transfer not found');
  return transfer;
}

// a voucher of a transfer written again with new lines; its number stays
async function rewriteVoucher(transaction, voucherId, { date, narration, refNo, lines }, stamp) {
  const total = lines.filter((line) => line.dc === 'Dr').reduce((sum, line) => sum + line.amount, 0);
  await runSql(
    'UPDATE Vouchers SET date = ?, narration = ?, refNo = ?, totalAmount = ?, updatedAt = ? WHERE id = ?',
    [date, narration, refNo || null, total, stamp, voucherId],
    transaction,
  );
  await runSql('DELETE FROM VoucherDetails WHERE voucherId = ?', [voucherId], transaction);
  for (const line of lines) {
    await runSql(
      'INSERT INTO VoucherDetails (voucherId, ledgerId, dc, amount, remarks, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?)',
      [voucherId, line.ledgerId, line.dc, line.amount, line.remarks, stamp, stamp],
      transaction,
    );
  }
}

// a change of a transfer's voucher goes to the audit trail with the voucher as it was and as it is
async function audited(transaction, voucherId, action, userName, change) {
  const before = await voucherSnapshot(voucherId, transaction);
  await change();
  const after = action === 'DELETED' ? null : await voucherSnapshot(voucherId, transaction);
  await writeVoucherAudit(transaction, {
    voucherId,
    voucherNumber: before ? before.voucherNumber : null,
    action,
    byUser: userName,
    before,
    after,
  });
}

async function deleteVoucherRows(transaction, voucherId) {
  await runSql('DELETE FROM VoucherDetails WHERE voucherId = ?', [voucherId], transaction);
  await runSql('DELETE FROM Vouchers WHERE id = ?', [voucherId], transaction);
}

async function checkedRaise(body, kind) {
  const raise = cleanRaise(body, kind);
  const problem = raiseProblem(raise, kind);
  if (problem) throw badRequest(problem);
  assertMyBranch(raise.branchCode);
  await assertAccounts(KINDS[kind].hasLines ? raise.lines.map((line) => line.ledgerId) : [raise.fromLedgerId]);
  await assertBranchKnown(raise.toBranch);
  return raise;
}

/** Save of the Raise page: the transfer and the raising branch's voucher. */
export async function saveRaise(body, userName) {
  const kind = kindOf(body && body.kind);
  const raise = await checkedRaise(body, kind);
  await ensureInterBranchTable();
  await assertMonthsOpen(raise.date);
  return sequelize.transaction(async (transaction) => {
    const toBranchLedgerId = await branchLedgerId(raise.toBranch, transaction);
    const voucher = await postBranchVoucher(transaction, {
      division: raise.division,
      base: baseOf(kind),
      date: raise.date,
      narration: raise.narration,
      refNo: raise.docNo,
      branchCode: raise.branchCode,
      by: userName || null,
      lines: raiseLinesOf(raise, kind, toBranchLedgerId),
    });
    const stamp = nowIso();
    await runSql(
      `INSERT INTO AccInterBranch (ibNo, type, fromBranch, toBranch, date, amount, fromLedgerId, toLines, refNo, narration, status, raiseVoucherId, raisedBy, raiseBoxes, createdAt, updatedAt)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        '',
        kind,
        raise.branchCode,
        raise.toBranch,
        raise.date,
        raise.amount,
        raise.fromLedgerId,
        // a journal transfer offers the other branch its lines on the other side
        JSON.stringify(mirrorLines(raise.lines)),
        raise.docNo || null,
        raise.narration,
        WAITING,
        voucher.id,
        userName || null,
        JSON.stringify(raiseBoxesOf(raise, {})),
        stamp,
        stamp,
      ],
      transaction,
    );
    const saved = (
      await selectRows('SELECT id FROM AccInterBranch WHERE raiseVoucherId = ?', [voucher.id], transaction)
    )[0];
    // the transfer's own number: its branch and its row, so a number is never given twice
    await runSql(
      'UPDATE AccInterBranch SET ibNo = ? WHERE id = ?',
      ['IB/' + raise.branchCode + '/' + saved.id, saved.id],
      transaction,
    );
    return { id: saved.id, voucherId: voucher.id, voucherNumber: voucher.vno };
  });
}

// a Raise can be changed or deleted only while the other branch has not accepted it
function assertWaiting(transfer) {
  if (transfer.status === WAITING) return;
  throw badRequest(
    transfer.status === ACCEPTED
      ? `Branch ${transfer.toBranch} has accepted this transfer - it can be changed only after that branch deletes its accept voucher`
      : 'This transfer is ' + String(transfer.status).toLowerCase() + ' - it cannot be changed',
  );
}

/** Modify of the Raise page: the branch and division it was raised from stay, everything else can change. */
export async function modifyRaise(transferId, body, userName) {
  const kind = kindOf(body && body.kind);
  await ensureInterBranchTable();
  const transfer = await transferOf(transferId, kind);
  assertWaiting(transfer);
  const boxes = boxesOf(transfer.raiseBoxes);
  const raise = await checkedRaise({ ...body, branchCode: transfer.fromBranch, division: boxes.division }, kind);
  await assertMonthsOpen(transfer.date, raise.date);
  return sequelize.transaction(async (transaction) => {
    const toBranchLedgerId = await branchLedgerId(raise.toBranch, transaction);
    const stamp = nowIso();
    await audited(transaction, transfer.raiseVoucherId, 'MODIFIED', userName, async () => {
      await rewriteVoucher(
        transaction,
        transfer.raiseVoucherId,
        {
          date: raise.date,
          narration: raise.narration,
          refNo: raise.docNo,
          lines: raiseLinesOf(raise, kind, toBranchLedgerId),
        },
        stamp,
      );
      await runSql(
        'UPDATE AccInterBranch SET toBranch = ?, date = ?, amount = ?, fromLedgerId = ?, toLines = ?, refNo = ?, narration = ?, raiseBoxes = ?, updatedAt = ? WHERE id = ?',
        [
          raise.toBranch,
          raise.date,
          raise.amount,
          raise.fromLedgerId,
          JSON.stringify(mirrorLines(raise.lines)),
          raise.docNo || null,
          raise.narration,
          JSON.stringify(raiseBoxesOf(raise, { modifiedBy: userName || '', modifiedOn: stamp })),
          stamp,
          transfer.id,
        ],
        transaction,
      );
    });
    return { id: transfer.id, voucherId: transfer.raiseVoucherId };
  });
}

/** Delete of the Raise page: the transfer and its voucher go; the audit trail keeps the voucher as it was. */
export async function deleteRaise(transferId, query, userName) {
  const kind = kindOf(query && query.kind);
  await ensureInterBranchTable();
  const transfer = await transferOf(transferId, kind);
  assertWaiting(transfer);
  assertMyBranch(transfer.fromBranch);
  await assertMonthsOpen(transfer.date);
  await sequelize.transaction(async (transaction) => {
    await audited(transaction, transfer.raiseVoucherId, 'DELETED', userName, async () => {
      await deleteVoucherRows(transaction, transfer.raiseVoucherId);
      await runSql('DELETE FROM AccInterBranch WHERE id = ?', [transfer.id], transaction);
    });
  });
}

// the lines of the receiving side kept beside a transfer: as accepted, for a journal transfer
const acceptedLinesOf = (transfer, accept) =>
  KINDS[transfer.type].hasLines ? JSON.stringify(accept.lines) : transfer.toLines;
// ... and as they were offered before the accept, when it is deleted
function offeredLinesOf(transfer) {
  const raised = cleanLines(boxesOf(transfer.raiseBoxes).lines);
  return raised.length ? JSON.stringify(mirrorLines(raised)) : transfer.toLines;
}

async function checkedAccept(body, transfer) {
  const accept = cleanAccept(body);
  const problem = acceptProblem(accept, transfer);
  if (problem) throw badRequest(problem);
  assertMyBranch(transfer.toBranch);
  await assertAccounts(KINDS[transfer.type].hasLines ? accept.lines.map((line) => line.ledgerId) : [accept.toLedgerId]);
  return accept;
}

/** Save of the Accept page: the receiving branch's voucher for a transfer that waits. */
export async function saveAccept(transferId, body, userName) {
  const kind = kindOf(body && body.kind);
  await ensureInterBranchTable();
  const transfer = await transferOf(transferId, kind);
  if (transfer.status !== WAITING)
    throw badRequest('This transfer is already ' + String(transfer.status).toLowerCase());
  const accept = await checkedAccept(body, transfer);
  await assertMonthsOpen(accept.date);
  return sequelize.transaction(async (transaction) => {
    const fromBranchLedgerId = await branchLedgerId(transfer.fromBranch, transaction);
    const voucher = await postBranchVoucher(transaction, {
      division: accept.division,
      base: baseOf(kind),
      date: accept.date,
      narration: accept.narration,
      refNo: transfer.refNo,
      branchCode: accept.branchCode,
      by: userName || null,
      lines: acceptLinesOf(transfer, accept, fromBranchLedgerId),
    });
    const stamp = nowIso();
    await runSql(
      'UPDATE AccInterBranch SET status = ?, acceptVoucherId = ?, toLedgerId = ?, toLines = ?, decidedBy = ?, decidedAt = ?, acceptBoxes = ?, updatedAt = ? WHERE id = ?',
      [
        ACCEPTED,
        voucher.id,
        accept.toLedgerId || null,
        acceptedLinesOf(transfer, accept),
        userName || null,
        stamp,
        JSON.stringify(acceptBoxesOf(accept, {})),
        stamp,
        transfer.id,
      ],
      transaction,
    );
    return { id: transfer.id, voucherId: voucher.id, voucherNumber: voucher.vno };
  });
}

async function acceptedTransfer(transferId, kind) {
  const transfer = await transferOf(transferId, kind);
  if (transfer.status !== ACCEPTED) throw badRequest('This transfer is not accepted');
  return transfer;
}

/** Modify of the Accept page: the date, the account it came into, the narration and who verified it. */
export async function modifyAccept(transferId, body, userName) {
  const kind = kindOf(body && body.kind);
  await ensureInterBranchTable();
  const transfer = await acceptedTransfer(transferId, kind);
  const boxes = boxesOf(transfer.acceptBoxes);
  const accept = await checkedAccept({ ...body, branchCode: transfer.toBranch, division: boxes.division }, transfer);
  await assertMonthsOpen(boxes.date, accept.date);
  return sequelize.transaction(async (transaction) => {
    const fromBranchLedgerId = await branchLedgerId(transfer.fromBranch, transaction);
    const stamp = nowIso();
    await audited(transaction, transfer.acceptVoucherId, 'MODIFIED', userName, async () => {
      await rewriteVoucher(
        transaction,
        transfer.acceptVoucherId,
        {
          date: accept.date,
          narration: accept.narration,
          refNo: transfer.refNo,
          lines: acceptLinesOf(transfer, accept, fromBranchLedgerId),
        },
        stamp,
      );
      await runSql(
        'UPDATE AccInterBranch SET toLedgerId = ?, toLines = ?, acceptBoxes = ?, updatedAt = ? WHERE id = ?',
        [
          accept.toLedgerId || null,
          acceptedLinesOf(transfer, accept),
          JSON.stringify(acceptBoxesOf(accept, { modifiedBy: userName || '', modifiedOn: stamp })),
          stamp,
          transfer.id,
        ],
        transaction,
      );
    });
    return { id: transfer.id, voucherId: transfer.acceptVoucherId };
  });
}

/** Delete of the Accept page: the accept voucher goes and the transfer waits to be accepted again. */
export async function deleteAccept(transferId, query, userName) {
  const kind = kindOf(query && query.kind);
  await ensureInterBranchTable();
  const transfer = await acceptedTransfer(transferId, kind);
  assertMyBranch(transfer.toBranch);
  await assertMonthsOpen(boxesOf(transfer.acceptBoxes).date);
  await sequelize.transaction(async (transaction) => {
    await audited(transaction, transfer.acceptVoucherId, 'DELETED', userName, async () => {
      await deleteVoucherRows(transaction, transfer.acceptVoucherId);
      await runSql(
        'UPDATE AccInterBranch SET status = ?, acceptVoucherId = NULL, toLedgerId = NULL, toLines = ?, decidedBy = NULL, decidedAt = NULL, acceptBoxes = NULL, updatedAt = ? WHERE id = ?',
        [WAITING, offeredLinesOf(transfer), nowIso(), transfer.id],
        transaction,
      );
    });
  });
}
