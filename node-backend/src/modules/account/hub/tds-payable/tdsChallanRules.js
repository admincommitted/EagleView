// TDS Payable Updation as on iCAFFE: the challan a TDS payment voucher was deposited with, and the deductions that
// challan pays for. A deduction is what one voucher credited to one TDS account; a challan may take all of it or a part.

export const SCOPES = ['Company', 'Branch', 'Division'];
export const MAX_ROWS = 2000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT_TOLERANCE = 0.005;

const text = (value, max) =>
  String(value ?? '')
    .trim()
    .slice(0, max);
const upper = (value, max) => text(value, max).toUpperCase();
const dateOf = (value) => {
  const day = String(value ?? '').slice(0, 10);
  return ISO_DATE.test(day) ? day : '';
};
const idOf = (value) => (Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : null);
const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
const idList = (value) => [
  ...new Set((Array.isArray(value) ? value : String(value ?? '').split(',')).map(idOf).filter(Boolean)),
];

/** A deduction is known by its voucher and the TDS account that voucher credited. */
export const deductionKey = (voucherId, tdsLedgerId) => voucherId + '-' + tdsLedgerId;

// ---- step 1: the TDS payment voucher

export const cleanVoucherQuery = (query = {}) => ({
  from: dateOf(query.from),
  to: dateOf(query.to),
  bankLedgerId: idOf(query.bankLedgerId),
  voucherNo: text(query.voucherNo, 250),
});

export function voucherQueryProblem(query) {
  if (!query.from) return 'Please select From date.';
  if (!query.to) return 'Please select To date.';
  return query.from > query.to ? 'From Date cannot be after To Date' : '';
}

/**
 * A TDS payment voucher from its lines: it debits a TDS account and is paid from a bank or cash account. TDS Amount is
 * what it debited to the TDS accounts; a voucher that only deducts TDS (a credit) is not one.
 */
export function paymentVoucherOf(lines, tdsLedgerIds, bankGroupIds) {
  let tdsAmount = 0;
  let bank = null;
  const sections = [];
  for (const line of lines) {
    const amount = Number(line.amount) || 0;
    if (tdsLedgerIds.has(line.ledgerId)) {
      tdsAmount += line.dc === 'Dr' ? amount : -amount;
      if (line.dc === 'Dr' && !sections.includes(line.name)) sections.push(line.name);
    } else if (line.dc === 'Cr' && bankGroupIds.has(line.groupId) && (!bank || amount > Number(bank.amount))) {
      bank = line;
    }
  }
  tdsAmount = money(tdsAmount);
  if (!bank || !(tdsAmount > 0) || !lines.length) return null;
  return {
    voucherId: lines[0].voucherId,
    voucherNo: lines[0].voucherNumber,
    voucherDate: dateOf(lines[0].date),
    bankLedgerId: bank.ledgerId,
    bankName: bank.name,
    tdsAmount,
    tdsSection: sections.join(', '),
  };
}

/** TDS Amount, Amt. Adjusted and Balance Amt. of a payment voucher. */
export const challanTotals = (tdsAmount, adjusted) => ({
  tdsAmount: money(tdsAmount),
  adjusted: money(adjusted),
  balance: money(tdsAmount - adjusted),
});

// ---- step 3: the deductions

export const cleanDeductionQuery = (query = {}) => {
  const scope = SCOPES.includes(query.scope) ? query.scope : '';
  const hasBranch = scope === 'Branch' || scope === 'Division';
  return {
    tdsLedgerIds: idList(query.tdsLedgerIds),
    scope,
    branchCode: hasBranch ? upper(query.branchCode, 20) : '',
    division: scope === 'Division' ? upper(query.division, 10) : '',
    partyLedgerId: idOf(query.partyLedgerId),
    from: dateOf(query.from),
    to: dateOf(query.to),
    paymentVoucherId: idOf(query.paymentVoucherId),
  };
};

export function deductionQueryProblem(query) {
  if (!query.tdsLedgerIds.length) return 'Please select TDS Account.';
  if (!query.from) return 'Please select From date.';
  if (!query.to) return 'Please select To date.';
  if (query.from > query.to) return 'From Date cannot be after To Date';
  const needsDivision = query.scope === 'Division' && !query.division;
  if ((query.scope === 'Branch' || query.scope === 'Division') && (!query.branchCode || needsDivision))
    return 'Please Select relevant Branch/Division.';
  return '';
}

/**
 * One line of the grid. Balance Amt is what this challan may take of the deduction: what was deducted less what other
 * challans have adjusted. A line this challan already holds carries flag T with its Adj. Amount and Eff. Date.
 */
export function deductionRowOf(deduction, adjustedElsewhere, own) {
  return {
    key: deductionKey(deduction.voucherId, deduction.tdsLedgerId),
    voucherId: deduction.voucherId,
    tdsLedgerId: deduction.tdsLedgerId,
    partyName: deduction.partyName || '',
    voucherNumber: deduction.voucherNumber || '',
    voucherDate: dateOf(deduction.voucherDate),
    balance: money((Number(deduction.amount) || 0) - (Number(adjustedElsewhere) || 0)),
    adjusted: own ? money(own.adjustedAmount) : 0,
    effectiveDate: own ? dateOf(own.effectiveDate) : '',
    flag: own ? 'T' : 'F',
    tdsLedgerName: deduction.tdsLedgerName || '',
  };
}

/** A deduction other challans have fully adjusted is not offered; one this challan holds always shows. */
export const keepsDeduction = (row) => row.flag === 'T' || row.balance > AMOUNT_TOLERANCE;

// ---- Save

/** The challan boxes and the ticked lines as the screen sends them. The four codes are kept in capitals. */
export const cleanChallan = (body = {}) => ({
  paymentVoucherId: idOf(body.paymentVoucherId),
  challanNo: upper(body.challanNo, 50),
  challanDate: dateOf(body.challanDate),
  bankBranch: upper(body.bankBranch, 50),
  bankChallanNo: upper(body.bankChallanNo, 50),
  instrument: text(body.instrument, 50),
  bsrCode: upper(body.bsrCode, 50),
  interest: money(body.interest),
  penalty: money(body.penalty),
  lines: (Array.isArray(body.lines) ? body.lines : []).map((line) => ({
    voucherId: idOf(line.voucherId),
    tdsLedgerId: idOf(line.tdsLedgerId),
    adjusted: money(line.adjusted),
    effectiveDate: dateOf(line.effectiveDate),
  })),
});

/** What the boxes alone stop a Save for. */
export function challanBoxProblem(challan) {
  if (!challan.paymentVoucherId) return 'Select the TDS payment voucher first (Query)';
  if (!challan.challanNo) return 'Please enter Challan No.';
  if (!challan.challanDate) return 'Please select Challan Date.';
  if (challan.interest < 0 || challan.penalty < 0) return 'Interest and Penalty cannot be less than zero';
  if (!challan.lines.length) return 'Please Select at least one record';
  const seen = new Set();
  for (const line of challan.lines) {
    if (!line.voucherId || !line.tdsLedgerId) return 'A record selected could not be read - Search again';
    const key = deductionKey(line.voucherId, line.tdsLedgerId);
    if (seen.has(key)) return 'A record is selected twice - Search again';
    seen.add(key);
    if (!(line.adjusted > 0)) return 'Please enter Adj. Amount of every record selected';
  }
  return '';
}

/**
 * What the amounts stop a Save for. `rows` are the deductions as they stand now (by key, each with its Balance Amt),
 * `tdsAmount` what the payment voucher paid, `heldByOthers` what lines of this challan that are not in this Save
 * already hold of it.
 */
export function challanAmountProblem(challan, { rows, tdsAmount, heldByOthers = 0 }) {
  let total = 0;
  for (const line of challan.lines) {
    const row = rows.get(deductionKey(line.voucherId, line.tdsLedgerId));
    if (!row) return 'A record selected is not a TDS deduction any more - Search again';
    if (line.adjusted > row.balance + AMOUNT_TOLERANCE)
      return `Adj. Amount of ${row.voucherNumber} cannot be more than its Balance Amt (${row.balance.toFixed(2)})`;
    total += line.adjusted;
  }
  if (money(total + heldByOthers) > money(tdsAmount) + AMOUNT_TOLERANCE)
    return 'Adjusted Amount can not be greater than TDS Balance Amount.!';
  return '';
}

// ---- Print: the deductions of a period with the challan that paid them

export const cleanSubmittedQuery = (query = {}) => ({ from: dateOf(query.from), to: dateOf(query.to) });
export const submittedQueryProblem = (query) => (!query.from || !query.to ? 'Please select Year.' : '');
