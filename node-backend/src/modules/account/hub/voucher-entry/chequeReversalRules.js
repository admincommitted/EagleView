// Cheque reversal of a Receipt or Payment (as on iCAFFE: "Post / Delete" with a reversal date): the cheque came back,
// so the voucher is undone on that date by a second voucher with every line the other way round. The first voucher is
// left as it is; what its party was paid or had paid shows as open again through the second one.

const OPPOSITE = { Receipt: 'Payment', Payment: 'Receipt' };
const flipped = (dc) => (dc === 'Dr' ? 'Cr' : 'Dr');
const isRealDay = (day) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day))) return false;
  const time = Date.parse(day + 'T00:00:00Z');
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day;
};

/** The kind of voucher that undoes this one: a Payment for a Receipt, a Receipt for a Payment. */
export const reversalTypeOf = (baseType) => OPPOSITE[baseType] || null;

/**
 * The first thing that stops Post; nothing when the reversal can be posted. `voucher` is the one to undo
 * ({ baseType, voucherNumber, date, status }), `bookKind` is 'bank', 'cash' or 'none', `existing` an earlier reversal.
 */
export function chequeReversalProblem({ voucher, date, today, bookKind, existing }) {
  if (!reversalTypeOf(voucher.baseType)) return 'Cheque reversal is for a Receipt or a Payment voucher';
  if (voucher.status === 'Rejected') return 'A rejected voucher is not in the books - there is nothing to reverse';
  if (existing) return 'Cheque reversal is already posted (' + existing.voucherNumber + ') - delete it first';
  if (bookKind === 'cash') return 'This voucher is in a cash book - there is no cheque to reverse';
  if (bookKind !== 'bank') return 'This voucher has no bank book - there is no cheque to reverse';
  if (!date || !isRealDay(date)) return 'Enter Reversal Date';
  if (date > today) return 'Reversal Date cannot be after today';
  if (date < String(voucher.date).slice(0, 10)) return 'Reversal Date cannot be before the voucher date';
  return null;
}

/** The lines of the voucher that undoes it: the same accounts and amounts, Dr and Cr the other way round. */
export const reversalDetailsOf = (lines) =>
  lines.map((line) => ({
    ledgerId: line.ledgerId,
    dc: flipped(line.dc),
    amount: Number(line.amount),
    costCentreId: line.costCentreId || null,
    remarks: ['Cheque reversal', line.remarks].filter(Boolean).join(' - '),
    ...(line.currency ? { currency: line.currency, roe: line.roe, amountFcy: line.amountFcy } : {}),
  }));
