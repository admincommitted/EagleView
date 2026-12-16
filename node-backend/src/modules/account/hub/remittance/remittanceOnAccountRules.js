// What the Remittance (On Account) screen (as on iCAFFE: a foreign-currency receipt or payment, set against the
// party's invoices or left on account) may save, and what it posts. No database here, so the checks and the posting
// can be run on their own.
//
// Inward is money received from the party, Outward money sent to it. Rem. Amount (FC) is what was remitted, net of
// TDS; the party's account moves by the remittance plus the TDS. An invoice is settled at its own exchange rate, the
// bank moves at the rate of the remittance, and the difference is the forex gain or loss.

const PAISA = 0.005;
const RUPEE = 1;
const INR = 'INR';
const INWARD = 'Inward';
const OUTWARD = 'Outward';
const ON_PARTY = 'Party';
const ON_US = 'Our Company';

export const REMITTANCE_DIRECTIONS = [INWARD, OUTWARD];
export const CHARGES_BORNE_BY = [ON_PARTY, ON_US];

const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';
const text = (value, max) => {
  const trimmed = isBlank(value) ? '' : String(value).trim();
  return max ? trimmed.slice(0, max) : trimmed;
};
const num = (value) => {
  const parsed = parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const round2 = (value) => Math.round(num(value) * 100) / 100;
const idOf = (value) => Number(value) || null;
const oneOf = (list, value, otherwise = '') => (list.includes(value) ? value : otherwise);
// a day as YYYY-MM-DD, or nothing when it is not a real day of the calendar (30 February)
const dayOf = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  const day = text(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const time = Date.parse(day + 'T00:00:00Z');
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day ? day : '';
};
const sumOf = (rows, amountOf) => round2(rows.reduce((total, row) => total + amountOf(row), 0));

/** The boxes that belong to the remittance as a whole. */
export function cleanRemittanceHeader(header) {
  return {
    branchCode: text(header.branchCode, 20).toUpperCase(),
    division: text(header.division, 2).toUpperCase(),
    date: dayOf(header.date),
    direction: oneOf(REMITTANCE_DIRECTIONS, header.direction),
    partyLedgerId: idOf(header.partyLedgerId),
    currency: text(header.currency, 3).toUpperCase(),
    exRate: num(header.exRate),
    remAmountFc: round2(header.remAmountFc),
    bankLedgerId: idOf(header.bankLedgerId),
    chqNo: text(header.chqNo),
    chqDate: dayOf(header.chqDate),
    gainLossLedgerId: idOf(header.gainLossLedgerId),
    bankChargeLedgerId: idOf(header.bankChargeLedgerId),
    bankChargeFc: round2(header.bankChargeFc),
    borneBy: oneOf(CHARGES_BORNE_BY, header.borneBy, ON_US),
    tdsLedgerId: idOf(header.tdsLedgerId),
    tdsRate: num(header.tdsRate),
    tdsOnFc: round2(header.tdsOnFc),
    narration: text(header.narration),
    verifiedBy: text(header.verifiedBy),
    verifiedDate: dayOf(header.verifiedDate),
  };
}

/** One invoice line: the bill with its own currency and rate (read from the books), and what this remittance settles. */
export function cleanRemittanceLine(line) {
  return {
    voucherId: idOf(line.voucherId),
    billNo: text(line.billNo, 50),
    billDate: dayOf(line.billDate),
    currency: text(line.currency, 3).toUpperCase(),
    billRate: num(line.billRate),
    billFc: round2(line.billFc),
    openFc: round2(line.openFc),
    tdsFc: round2(line.tdsFc),
    paidFc: round2(line.paidFc),
    docketNo: text(line.docketNo, 50),
  };
}

/** The first thing wrong with an invoice line (a cleaned one); nothing when it can be added. */
export function remittanceLineProblem(header, line) {
  const owed = header.direction === OUTWARD ? 'payable' : 'receivable';
  if (!line.voucherId) return 'Select Bill No';
  if (!(line.billRate > 0)) return 'Bill ' + line.billNo + ' has no exchange rate in the books';
  if (header.currency && line.currency !== header.currency) {
    return 'Bill ' + line.billNo + ' is in ' + (line.currency || INR) + ' - the remittance is in ' + header.currency;
  }
  if (line.tdsFc < 0 || line.paidFc < 0) return 'TDS (FC) and Paid (FC) cannot be less than zero';
  if (!(line.paidFc > 0) && !(line.tdsFc > 0)) return 'Enter Paid (FC)';
  if (line.paidFc - line.openFc > PAISA)
    return 'Paid (FC) cannot be above the ' + owed + ' (' + line.openFc.toFixed(2) + ')';
  if (line.paidFc + line.tdsFc - line.openFc > PAISA) {
    return 'Paid (FC) + TDS (FC) cannot be above the ' + owed + ' (' + line.openFc.toFixed(2) + ')';
  }
  if (!line.docketNo) return 'Select Docket No';
  return null;
}

/** Gain (+) or loss (-) of one invoice line: the difference of the two rates on what it settles. */
export function lineGainLossOf(header, line) {
  const settledFc = line.paidFc + line.tdsFc;
  const difference = round2(settledFc * header.exRate) - round2(settledFc * line.billRate);
  return round2(header.direction === OUTWARD ? -difference : difference);
}

/**
 * Every figure the screen shows locked, in FC and in rupees. The party moves by the remittance plus the TDS (less
 * bank charges it bears on an Inward one); the bank by the remittance less (Inward) or plus (Outward, borne by us)
 * the bank charges.
 */
export function remittanceTotalsOf(header, lines) {
  const rate = header.exRate;
  const isInward = header.direction !== OUTWARD;
  const isOnParty = header.borneBy === ON_PARTY;
  const tdsFc = round2((header.tdsOnFc * header.tdsRate) / 100);
  const chargeFc = header.bankChargeFc;
  const partyFc = round2(header.remAmountFc + tdsFc - (isInward && isOnParty ? chargeFc : 0));
  const bankFc = round2(isInward ? header.remAmountFc - chargeFc : header.remAmountFc + (isOnParty ? 0 : chargeFc));
  const paidOnInvoicesFc = sumOf(lines, (line) => line.paidFc);
  const tdsOnInvoicesFc = sumOf(lines, (line) => line.tdsFc);
  const settledFc = round2(paidOnInvoicesFc + tdsOnInvoicesFc);
  const settledInr = sumOf(lines, (line) => round2((line.paidFc + line.tdsFc) * line.billRate));
  const onAccountFc = round2(partyFc - settledFc);
  const gainLoss = sumOf(lines, (line) => lineGainLossOf(header, line));
  return {
    remInr: round2(header.remAmountFc * rate),
    tdsFc,
    tdsInr: round2(tdsFc * rate),
    chargeInr: round2(chargeFc * rate),
    expenseInr: isOnParty ? 0 : round2(chargeFc * rate),
    partyFc,
    partyInr: round2(settledInr + round2(onAccountFc * rate)),
    bankFc,
    bankInr: round2(bankFc * rate),
    paidOnInvoicesFc,
    paidOnInvoicesInr: sumOf(lines, (line) => round2(line.paidFc * line.billRate)),
    tdsOnInvoicesFc,
    tdsOnInvoicesInr: sumOf(lines, (line) => round2(line.tdsFc * line.billRate)),
    settledFc,
    settledInr,
    onAccountFc,
    onAccountInr: round2(onAccountFc * rate),
    forexGain: gainLoss > 0 ? gainLoss : 0,
    forexLoss: gainLoss < 0 ? -gainLoss : 0,
  };
}

/**
 * The first thing that stops Save / Modify, in the order of the boxes; nothing when it can be saved. `bankKind` says
 * what the picked book is ('bank', 'cash' or 'other').
 */
export function remittanceProblem(header, lines, { today, bankKind }) {
  if (!header.date) return 'Enter Voucher Dt';
  if (header.date > today) return 'Voucher Dt cannot be after today';
  if (!header.branchCode || !header.division) return 'Select Branch';
  if (!header.direction) return 'Select Inward / Outward';
  if (!header.partyLedgerId) return 'Select Party Name';
  if (!header.currency) return 'Select Currency';
  if (header.currency === INR)
    return 'A remittance is in a foreign currency - use the Receipt / Payment Voucher for INR';
  if (!(header.exRate > 0)) return 'Enter Ex. Rt.';
  if (!(header.remAmountFc > 0)) return 'Enter Rem. Amount (FC)';
  if (!header.bankLedgerId) return 'Select Bank Book';
  if (bankKind !== 'bank') return 'Select a Bank book - this Book is not under Bank Accounts';
  if (!header.chqNo) return 'Enter CQ/DD No';
  if (header.chqNo.length > 25) return 'CQ/DD No can be at most 25 characters';
  if (!header.gainLossLedgerId) return 'Select Forex Gain/Loss Account';
  if (header.bankChargeFc < 0) return 'Bank Charges cannot be less than zero';
  if (header.bankChargeFc > 0 && header.borneBy === ON_US && !header.bankChargeLedgerId)
    return 'Select Bank Charges Account';
  if (header.direction === INWARD && header.bankChargeFc >= header.remAmountFc) {
    return 'Bank Charges should be less than the Rem. Amount';
  }
  const totals = remittanceTotalsOf(header, lines);
  if (totals.tdsFc < 0) return 'TDS cannot be less than zero';
  if (totals.tdsFc > 0 && !header.tdsLedgerId) return 'Select TDS Account';
  const seen = new Set();
  for (const [index, line] of lines.entries()) {
    const problem = remittanceLineProblem(header, line);
    if (problem) return 'Line ' + (index + 1) + ': ' + problem;
    if (seen.has(line.voucherId)) return 'Line ' + (index + 1) + ': Bill ' + line.billNo + ' is already in the list';
    seen.add(line.voucherId);
  }
  if (totals.tdsOnInvoicesFc - totals.tdsFc > PAISA) {
    return 'TDS on the invoices (' + totals.tdsOnInvoicesFc.toFixed(2) + ') is more than the TDS Amt of the remittance';
  }
  if (round2((totals.settledFc - totals.partyFc) * header.exRate) > RUPEE) {
    return (
      'The invoices settled (' +
      totals.settledFc.toFixed(2) +
      ') are more than the remittance covers (' +
      totals.partyFc.toFixed(2) +
      ')'
    );
  }
  if (!header.narration) return 'Enter Narration';
  if (header.narration.length > 150) return 'Narration can be at most 150 characters';
  if (header.verifiedBy.length > 50) return 'Verified By can be at most 50 characters';
  if (header.verifiedDate && header.verifiedDate > today) return 'Verified Dt cannot be after today';
  return null;
}

/**
 * The Dr / Cr lines and the set-off of the invoices.
 *
 *   Inward:   bank Dr | bank charges Dr (borne by us) | TDS Dr | party Cr | forex gain Cr or loss Dr
 *   Outward:  party Dr | bank charges Dr (borne by us) | bank Cr | TDS Cr | forex gain Cr or loss Dr
 *
 * The forex line is what makes the two sides equal: the invoices are settled at their own rates.
 */
export function remittancePostingOf(header, lines) {
  const totals = remittanceTotalsOf(header, lines);
  const isInward = header.direction !== OUTWARD;
  const [toBank, toParty] = isInward ? ['Dr', 'Cr'] : ['Cr', 'Dr'];
  const fc = (amountFcy) => ({ currency: header.currency, roe: header.exRate, amountFcy });
  const cheque = 'CQ/DD ' + header.chqNo;
  const details = [];
  const post = (ledgerId, dc, amount, rest = {}) => {
    if (round2(amount) > 0) details.push({ ledgerId, dc, amount: round2(amount), ...rest });
  };
  post(header.bankLedgerId, toBank, totals.bankInr, {
    remarks: header.direction + ' remittance - ' + cheque,
    ...fc(totals.bankFc),
  });
  post(header.bankChargeLedgerId, 'Dr', totals.expenseInr, {
    remarks: 'Bank charges - ' + cheque,
    ...fc(header.bankChargeFc),
  });
  post(header.tdsLedgerId, toBank, totals.tdsInr, {
    remarks: 'TDS @' + header.tdsRate + '% on ' + header.currency + ' ' + header.tdsOnFc,
    ...fc(totals.tdsFc),
  });
  post(header.partyLedgerId, toParty, totals.partyInr, {
    remarks: 'Remittance ' + header.currency + ' ' + header.remAmountFc + ' @ ' + header.exRate,
    ...fc(totals.partyFc),
  });
  const sideTotal = (side) =>
    sumOf(
      details.filter((line) => line.dc === side),
      (line) => line.amount,
    );
  const difference = round2(sideTotal('Dr') - sideTotal('Cr'));
  post(header.gainLossLedgerId, difference > 0 ? 'Cr' : 'Dr', Math.abs(difference), {
    remarks: difference > 0 ? 'Forex gain' : 'Forex loss',
  });
  const allocations = lines.map((line) => ({
    ledgerId: header.partyLedgerId,
    againstVoucherId: line.voucherId,
    refNo: line.billNo || null,
    refType: 'AGAINST',
    amount: round2((line.paidFc + line.tdsFc) * line.billRate),
    amountFcy: round2(line.paidFc + line.tdsFc),
  }));
  return { details, allocations, jobNo: (lines[0] && lines[0].docketNo) || null, refNo: header.chqNo, totals };
}
