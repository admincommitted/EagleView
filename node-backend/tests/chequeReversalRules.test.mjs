// Rules of the cheque reversal of a Receipt / Payment voucher that need no database.
// Run: node tests/chequeReversalRules.test.mjs
import assert from 'node:assert/strict';
import {
  chequeReversalProblem,
  reversalDetailsOf,
  reversalTypeOf,
} from '../src/modules/account/hub/voucher-entry/chequeReversalRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};
const voucher = { baseType: 'Receipt', voucherNumber: 'BA/DEL/AE/5', date: '2026-12-01', status: 'Approved' };
const problem = (extra) =>
  chequeReversalProblem({
    voucher,
    date: '2026-12-10',
    today: '2026-12-13',
    bookKind: 'bank',
    existing: null,
    ...extra,
  });

same([reversalTypeOf('Receipt'), reversalTypeOf('Payment'), reversalTypeOf('Journal')], ['Payment', 'Receipt', null]);
same(problem({}), null);
same(
  problem({ voucher: { ...voucher, baseType: 'Journal' } }),
  'Cheque reversal is for a Receipt or a Payment voucher',
);
same(
  problem({ voucher: { ...voucher, status: 'Rejected' } }),
  'A rejected voucher is not in the books - there is nothing to reverse',
);
same(
  problem({ existing: { voucherNumber: 'BA/DEL/AE/9' } }),
  'Cheque reversal is already posted (BA/DEL/AE/9) - delete it first',
);
same(problem({ bookKind: 'cash' }), 'This voucher is in a cash book - there is no cheque to reverse');
same(problem({ bookKind: 'none' }), 'This voucher has no bank book - there is no cheque to reverse');
same(problem({ date: '' }), 'Enter Reversal Date');
same(problem({ date: '2026-02-30' }), 'Enter Reversal Date');
same(problem({ date: '2026-12-14' }), 'Reversal Date cannot be after today');
same(problem({ date: '2026-11-30' }), 'Reversal Date cannot be before the voucher date');
same(problem({ date: '2026-12-01' }), null, 'the cheque may come back on the day of the voucher');

same(
  reversalDetailsOf([
    { ledgerId: 1, dc: 'Dr', amount: '9800', costCentreId: 4, remarks: null },
    { ledgerId: 5, dc: 'Dr', amount: 200, remarks: 'TDS 194C' },
    { ledgerId: 3, dc: 'Cr', amount: 10000, remarks: 'INV/1', currency: 'USD', roe: 80, amountFcy: 125 },
  ]),
  [
    { ledgerId: 1, dc: 'Cr', amount: 9800, costCentreId: 4, remarks: 'Cheque reversal' },
    { ledgerId: 5, dc: 'Cr', amount: 200, costCentreId: null, remarks: 'Cheque reversal - TDS 194C' },
    {
      ledgerId: 3,
      dc: 'Dr',
      amount: 10000,
      costCentreId: null,
      remarks: 'Cheque reversal - INV/1',
      currency: 'USD',
      roe: 80,
      amountFcy: 125,
    },
  ],
);

console.log('Cheque reversal rules: ' + checks + ' checks pass');
