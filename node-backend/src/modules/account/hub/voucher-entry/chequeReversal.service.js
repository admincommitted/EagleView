import { createVoucher } from '../../voucher/voucher.service.js';
import { deleteVoucher } from '../voucher-changes/voucherChanges.service.js';
import { runSql, selectRows, selectRowsOrEmpty } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { ensureVoucherEntryTable } from '../shared/hubTables.service.js';
import { loadGroupTree } from '../shared/groupTree.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import { chequeReversalProblem, reversalDetailsOf, reversalTypeOf } from './chequeReversalRules.js';

// The voucher that undoes a bounced cheque is kept apart from the vouchers typed on the screens: its row in
// AccVoucherEntry has screen 'reversal' and, as Reference No, the id of the voucher it undoes.

export const REVERSAL_SCREEN = 'reversal';
const BASE_TYPE = { receipt: 'Receipt', payment: 'Payment' };
// the number of a reversal whose branch has no number series
const NUMBER_PREFIX = 'CR';

const localToday = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join(
    '-',
  );
};
const asRefusal = (error) => (error.statusCode || error.status ? error : badRequest(error.message));

/** The cheque reversal posted for a voucher ({ id, voucherNumber, date }), or nothing. */
export async function reversalOf(voucherId) {
  const found = await selectRowsOrEmpty(
    'SELECT v.id, v.voucherNumber, v.date FROM AccVoucherEntry e JOIN Vouchers v ON v.id = e.voucherId WHERE e.screen = ? AND e.referenceNo = ?',
    [REVERSAL_SCREEN, String(Number(voucherId) || 0)],
  );
  return found[0] || null;
}

// the voucher to undo, of the screen it is asked from
async function voucherToReverse(screenName, voucherId) {
  const baseType = BASE_TYPE[screenName];
  if (!baseType) throw notFound('Cheque reversal is for the Receipt and Payment screens');
  const voucher = (
    await selectRows(
      'SELECT v.*, t.baseType FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId WHERE v.id = ?',
      [voucherId],
    )
  )[0];
  if (!voucher || voucher.baseType !== baseType) throw notFound('Voucher not found');
  return voucher;
}

// whether the voucher moved a bank book ('bank'), only a cash book ('cash') or neither ('none')
async function bookKindOf(lines) {
  const { groups, descendants } = await loadGroupTree();
  const under = (pattern) =>
    descendants(groups.filter((group) => pattern.test(String(group.name).trim())).map((group) => group.id));
  const bankGroups = under(/^bank\b/i);
  const cashGroups = under(/^cash([- ]in[- ]hand)?$/i);
  if (lines.some((line) => bankGroups.has(line.groupId))) return 'bank';
  return lines.some((line) => cashGroups.has(line.groupId)) ? 'cash' : 'none';
}

/** Post: the voucher is undone on the reversal date by a voucher of the opposite kind. Answers that voucher. */
export async function postChequeReversal(screenName, voucherId, body, user) {
  await ensureVoucherEntryTable();
  const voucher = await voucherToReverse(screenName, voucherId);
  const lines = await selectRows(
    'SELECT d.*, l.groupId FROM VoucherDetails d JOIN AccountLedgers l ON l.id = d.ledgerId WHERE d.voucherId = ? ORDER BY d.id',
    [voucher.id],
  );
  const date = String((body && body.date) || '').slice(0, 10);
  const problem = chequeReversalProblem({
    voucher,
    date,
    today: localToday(),
    bookKind: await bookKindOf(lines),
    existing: await reversalOf(voucher.id),
  });
  if (problem) throw badRequest(problem);
  const typeName = reversalTypeOf(voucher.baseType);
  const type = (await selectRows('SELECT TOP 1 id FROM VoucherTypes WHERE baseType = ? ORDER BY id', [typeName]))[0];
  if (!type) throw badRequest('Voucher type "' + typeName + '" is missing - add it in Masters first');
  const row = (
    await selectRows('SELECT bookLedgerId, chqNo FROM AccVoucherEntry WHERE voucherId = ?', [voucher.id])
  )[0];
  const chqNo = (row && row.chqNo) || voucher.refNo || '';
  const voucherBody = {
    voucherTypeId: type.id,
    voucherNumber: '',
    date,
    narration: 'Cheque reversal of ' + voucher.voucherNumber + (chqNo ? ' - Chq/DD ' + chqNo : ''),
    details: reversalDetailsOf(lines),
    allocations: [],
    jobNo: voucher.jobNo || null,
    branchCode: voucher.branchCode,
    ownBranch: voucher.branchCode,
    division: voucher.division,
    refNo: chqNo || null,
  };
  try {
    const saved = await createVoucher(voucherBody, user, async (posted, transaction) => {
      if (!String(posted.voucherNumber || '').trim()) {
        const number = NUMBER_PREFIX + '/' + posted.id;
        await runSql('UPDATE Vouchers SET voucherNumber = ? WHERE id = ?', [number, posted.id], transaction);
      }
      const stamp = nowIso();
      await runSql(
        'INSERT INTO AccVoucherEntry (voucherId, screen, bookLedgerId, referenceNo, chqNo, chqDate, entries, enteredBy, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?)',
        [
          posted.id,
          REVERSAL_SCREEN,
          (row && row.bookLedgerId) || null,
          String(voucher.id),
          String(chqNo).slice(0, 25) || null,
          date,
          JSON.stringify({ of: voucher.id, voucherNumber: voucher.voucherNumber }),
          user.name || null,
          stamp,
          stamp,
        ],
        transaction,
      );
    });
    return (await reversalOf(voucher.id)) || { id: saved.data.id };
  } catch (error) {
    throw asRefusal(error);
  }
}

/** Delete: the reversal goes out of the books; the voucher it undid stands as before. */
export async function deleteChequeReversal(screenName, voucherId, userName) {
  await ensureVoucherEntryTable();
  const voucher = await voucherToReverse(screenName, voucherId);
  const reversal = await reversalOf(voucher.id);
  if (!reversal) throw badRequest('No cheque reversal is posted for this voucher');
  await deleteVoucher(reversal.id, userName);
}
