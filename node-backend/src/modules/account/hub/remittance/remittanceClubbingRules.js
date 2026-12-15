// What Remittance (Clubbing & Posting) (as on iCAFFE: the invoices of a tie-up agent are clubbed under one Remittance
// No, then the remittance for the net amount is posted) may save, and what posting it writes. No database here, so
// the checks and the posting can be run on their own.
//
// Step 1 clubs the agent's foreign-currency invoices: what the agent owes us (receivable) and what we owe it
// (payable), each with the TDS on it. FC Amt = (receivable - its TDS) - (payable - its TDS): above zero the agent
// remits to us (Inward), below zero we remit to it (Outward).
// Step 2 posts that remittance: every invoice is settled at its own rate, the bank moves at the rate of the day, and
// the difference is the exchange gain or loss.

const PAISA = 0.005;
const INR = 'INR';
export const RECEIVABLE = 'R';
export const PAYABLE = 'P';
const GST_HEADS = ['sgst', 'cgst', 'igst'];

const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';
const isOn = (value) => value === true || value === 1 || value === '1' || value === 'true';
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
// a day as YYYY-MM-DD, or nothing when it is not a real day of the calendar (30 February)
const dayOf = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  const day = text(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const time = Date.parse(day + 'T00:00:00Z');
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day ? day : '';
};
const sumOf = (rows, amountOf) => round2(rows.reduce((total, row) => total + amountOf(row), 0));

// ---------------------------------------------------------------- step 1: Club Invoices

/** The boxes of the clubbing. The agent's bills to us may sit in a creditor account of its own. */
export function cleanClubHeader(header) {
  return {
    branchCode: text(header.branchCode, 20).toUpperCase(),
    division: text(header.division, 2).toUpperCase(),
    date: dayOf(header.date),
    partyLedgerId: idOf(header.partyLedgerId),
    creditorLedgerId: idOf(header.creditorLedgerId),
    isRoundOff: isOn(header.isRoundOff) ? 1 : 0,
    narration: text(header.narration),
    verifiedBy: text(header.verifiedBy),
    asOnDate: dayOf(header.asOnDate),
  };
}

/** One clubbed invoice: the invoice as the books have it, and the TDS on it. It is clubbed for all that is open. */
export function cleanClubLine(line) {
  return {
    voucherId: idOf(line.voucherId),
    side: line.side === PAYABLE ? PAYABLE : RECEIVABLE,
    billNo: text(line.billNo, 50),
    billDate: dayOf(line.billDate),
    docketNo: text(line.docketNo, 50),
    currency: text(line.currency, 3).toUpperCase(),
    billRate: num(line.billRate),
    billFc: round2(line.billFc),
    openFc: round2(line.openFc),
    tdsFc: round2(line.tdsFc),
  };
}

const inrOf = (line, amountFc) => round2(amountFc * line.billRate);

/** The locked totals of the clubbing, as the screen shows them. */
export function clubTotalsOf(header, lines) {
  const of = (side) => lines.filter((line) => line.side === side);
  const receivableFc = sumOf(of(RECEIVABLE), (line) => line.openFc);
  const payableFc = sumOf(of(PAYABLE), (line) => line.openFc);
  const tdsReceivableFc = sumOf(of(RECEIVABLE), (line) => line.tdsFc);
  const tdsPayableFc = sumOf(of(PAYABLE), (line) => line.tdsFc);
  const debitAmount = sumOf(of(RECEIVABLE), (line) => inrOf(line, line.openFc));
  const creditAmount = sumOf(of(PAYABLE), (line) => inrOf(line, line.openFc));
  const tdsReceivableInr = sumOf(of(RECEIVABLE), (line) => inrOf(line, line.tdsFc));
  const tdsPayableInr = sumOf(of(PAYABLE), (line) => inrOf(line, line.tdsFc));
  const fcAmount = round2(receivableFc - tdsReceivableFc - (payableFc - tdsPayableFc));
  const beforeRounding = round2(debitAmount - tdsReceivableInr - (creditAmount - tdsPayableInr));
  return {
    currency: lines.length ? lines[0].currency : '',
    receivableFc,
    tdsReceivableFc,
    tdsReceivableInr,
    payableFc,
    tdsPayableFc,
    tdsPayableInr,
    debitAmount,
    creditAmount,
    totalDeduction: round2(tdsReceivableFc + tdsPayableFc),
    fcAmount,
    total: header.isRoundOff ? Math.round(beforeRounding) : beforeRounding,
    direction: fcAmount < 0 ? 'Outward' : 'Inward',
  };
}

/** The first thing that stops "Club Invoices"; nothing when the clubbing can be saved. */
export function clubProblem(header, lines, { today }) {
  if (!header.partyLedgerId) return 'Select Party';
  if (!header.branchCode || !header.division) return 'Select Branch';
  if (!header.date) return 'Enter Date';
  if (header.date > today) return 'Date cannot be after today';
  if (!lines.length) return 'Tick the invoices to club';
  const seen = new Set();
  for (const line of lines) {
    if (!line.voucherId) return 'An invoice of the list is not in the books - Query again';
    if (seen.has(line.voucherId)) return 'Invoice ' + line.billNo + ' is ticked twice';
    seen.add(line.voucherId);
    if (!line.currency || line.currency === INR || !(line.billRate > 0)) {
      return 'Invoice ' + line.billNo + ' is not in a foreign currency - it cannot be clubbed';
    }
    if (line.currency !== lines[0].currency) return 'Invoices of different currencies cannot be clubbed';
    if (!(line.openFc > 0)) return 'Invoice ' + line.billNo + ' has nothing open';
    if (line.tdsFc < 0 || line.tdsFc - line.openFc > PAISA) {
      return (
        'TDS of invoice ' + line.billNo + ' cannot be more than what is open on it (' + line.openFc.toFixed(2) + ')'
      );
    }
  }
  if (Math.abs(clubTotalsOf(header, lines).fcAmount) < PAISA) return 'FC Amt cannot be 0';
  if (!header.narration) return 'Enter Narration';
  if (header.narration.length > 150) return 'Narration can be at most 150 characters';
  if (header.verifiedBy.length > 50) return 'Verified By can be at most 50 characters';
  if (header.asOnDate && header.asOnDate > today) return 'As On Date cannot be after today';
  return null;
}

// ---------------------------------------------------------------- step 2: Post the remittance

const cleanTdsBlock = (block) => ({ ledgerId: idOf(block.ledgerId), exRate: num(block.exRate) });

/** The boxes of the posting. Each GST head of the bank charges has its account, % and amount. */
export function cleanClubPosting(posting) {
  const gst = Object.fromEntries(
    GST_HEADS.flatMap((head) => [
      [head + 'LedgerId', idOf(posting[head + 'LedgerId'])],
      [head + 'Rate', num(posting[head + 'Rate'])],
      [head + 'Amount', round2(posting[head + 'Amount'])],
    ]),
  );
  return {
    date: dayOf(posting.date),
    exRate: num(posting.exRate),
    remittedFc: round2(posting.remittedFc),
    gainLossLedgerId: idOf(posting.gainLossLedgerId),
    bankLedgerId: idOf(posting.bankLedgerId),
    bankChargeFc: round2(posting.bankChargeFc),
    bankChargeLedgerId: idOf(posting.bankChargeLedgerId),
    chqNo: text(posting.chqNo),
    chqDate: dayOf(posting.chqDate),
    ...gst,
    sac: text(posting.sac, 8),
    tdsReceivable: cleanTdsBlock(posting.tdsReceivable || {}),
    tdsPayable: cleanTdsBlock(posting.tdsPayable || {}),
    narration: text(posting.narration),
    verifiedBy: text(posting.verifiedBy),
    verifiedDate: dayOf(posting.verifiedDate),
  };
}

/**
 * The locked figures of the posting: Invoice Amt in FC and rupees (at the invoices' own rates), Remitted Amt, the
 * bank charges and their GST, the two TDS amounts, what the bank moves by, and the gain or loss.
 */
export function clubPostingTotalsOf(header, lines, posting) {
  const club = clubTotalsOf(header, lines);
  const isInward = club.direction === 'Inward';
  const remittedInr = round2(posting.remittedFc * posting.exRate);
  const chargeInr = round2(posting.bankChargeFc * posting.exRate);
  const gstInr = sumOf(GST_HEADS, (head) => posting[head + 'Amount']);
  const tdsReceivableInr = round2(club.tdsReceivableFc * posting.tdsReceivable.exRate);
  const tdsPayableInr = round2(club.tdsPayableFc * posting.tdsPayable.exRate);
  // the bank takes its charges (and the GST on them) out of an inward remittance, and on top of an outward one
  const bankInr = round2(isInward ? remittedInr - chargeInr - gstInr : remittedInr + chargeInr + gstInr);
  const debits = (isInward ? bankInr : 0) + chargeInr + gstInr + tdsReceivableInr + club.creditAmount;
  const credits = (isInward ? 0 : bankInr) + tdsPayableInr + club.debitAmount;
  const gainLoss = round2(debits - credits);
  return {
    ...club,
    invoiceFc: Math.abs(club.fcAmount),
    invoiceInr: Math.abs(round2(club.debitAmount - club.tdsReceivableInr - (club.creditAmount - club.tdsPayableInr))),
    remittedInr,
    chargeInr,
    gstInr,
    tdsReceivableInr,
    tdsPayableInr,
    bankInr,
    gainLoss,
  };
}

/**
 * The first thing that stops "Post Invoice"; nothing when the remittance can be posted. `bankKind` says what the
 * picked book is ('bank', 'cash' or 'other').
 */
export function clubPostingProblem(header, lines, posting, { today, bankKind }) {
  const club = clubTotalsOf(header, lines);
  if (!posting.date) return 'Enter Voucher Date';
  if (posting.date > today) return 'Voucher Date cannot be after today';
  if (!(posting.exRate > 0)) return 'Enter Ex Rate';
  if (!(posting.remittedFc > 0)) return 'Enter Remitted Amt (FC)';
  if (Math.abs(posting.remittedFc - Math.abs(club.fcAmount)) > PAISA) {
    return (
      'Remitted Amt (FC) should be the FC Amt of the clubbing (' +
      Math.abs(club.fcAmount).toFixed(2) +
      ') - what the bank kept goes in Bank Charges'
    );
  }
  if (!posting.gainLossLedgerId) return 'Select Gain/Loss Account';
  if (!posting.bankLedgerId) return 'Select Bank Book';
  if (bankKind !== 'bank') return 'Select a Bank book - this Book is not under Bank Accounts';
  if (posting.bankChargeFc < 0) return 'Bank Charges cannot be less than zero';
  if (posting.bankChargeFc > 0 && !posting.bankChargeLedgerId) return 'Select Bank Charges Account';
  if (!posting.chqNo) return 'Enter CQ/DD No';
  if (posting.chqNo.length > 25) return 'CQ/DD No can be at most 25 characters';
  if (!posting.chqDate) return 'Enter CQ/DD Date';
  for (const head of GST_HEADS) {
    const name = head.toUpperCase();
    if (posting[head + 'Amount'] < 0) return name + ' on the bank charges cannot be less than zero';
    if (posting[head + 'Amount'] > 0 && !posting[head + 'LedgerId'])
      return 'Select the ' + name + ' Account of the bank charges';
  }
  if (club.tdsReceivableFc > 0 && !posting.tdsReceivable.ledgerId) return 'Select TDS Receivable Account';
  if (club.tdsReceivableFc > 0 && !(posting.tdsReceivable.exRate > 0)) return 'Enter the Ex Rate of TDS Receivable';
  if (club.tdsPayableFc > 0 && !posting.tdsPayable.ledgerId) return 'Select TDS Payable Account';
  if (club.tdsPayableFc > 0 && !(posting.tdsPayable.exRate > 0)) return 'Enter the Ex Rate of TDS Payable';
  const totals = clubPostingTotalsOf(header, lines, posting);
  if (!(totals.bankInr > 0)) return 'Bank Charges and their GST are more than the remittance';
  if (!posting.narration) return 'Enter Narration';
  if (posting.narration.length > 150) return 'Narration can be at most 150 characters';
  if (posting.verifiedBy.length > 50) return 'Verified By can be at most 50 characters';
  if (posting.verifiedDate && posting.verifiedDate > today) return 'Verified Date cannot be after today';
  return null;
}

/**
 * The Dr / Cr lines and the set-off of every clubbed invoice.
 *
 *   bank Dr (Inward) or Cr (Outward) | bank charges Dr | GST on them Dr | TDS receivable Dr | TDS payable Cr
 *   | agent Cr (the receivable invoices, at their own rates) | agent Dr (the payable ones) | gain Cr or loss Dr
 */
export function clubPostingOf(header, lines, posting) {
  const totals = clubPostingTotalsOf(header, lines, posting);
  const isInward = totals.direction === 'Inward';
  const fc = (amountFcy, roe = posting.exRate) => ({ currency: totals.currency, roe, amountFcy });
  const cheque = 'CQ/DD ' + posting.chqNo;
  const payableLedgerId = header.creditorLedgerId || header.partyLedgerId;
  const details = [];
  const post = (ledgerId, dc, amount, rest = {}) => {
    if (round2(amount) > 0) details.push({ ledgerId, dc, amount: round2(amount), ...rest });
  };
  post(posting.bankLedgerId, isInward ? 'Dr' : 'Cr', totals.bankInr, {
    remarks: totals.direction + ' remittance - ' + cheque,
    ...fc(posting.remittedFc),
  });
  post(posting.bankChargeLedgerId, 'Dr', totals.chargeInr, {
    remarks: 'Bank charges - ' + cheque,
    ...fc(posting.bankChargeFc),
  });
  for (const head of GST_HEADS) {
    post(posting[head + 'LedgerId'], 'Dr', posting[head + 'Amount'], {
      remarks:
        head.toUpperCase() +
        ' @' +
        posting[head + 'Rate'] +
        '% on bank charges' +
        (posting.sac ? ' - SAC ' + posting.sac : ''),
    });
  }
  post(posting.tdsReceivable.ledgerId, 'Dr', totals.tdsReceivableInr, {
    remarks: 'TDS receivable',
    ...fc(totals.tdsReceivableFc, posting.tdsReceivable.exRate),
  });
  post(posting.tdsPayable.ledgerId, 'Cr', totals.tdsPayableInr, {
    remarks: 'TDS payable',
    ...fc(totals.tdsPayableFc, posting.tdsPayable.exRate),
  });
  post(header.partyLedgerId, 'Cr', totals.debitAmount, {
    remarks: 'Invoices clubbed - ' + cheque,
    ...fc(totals.receivableFc),
  });
  post(payableLedgerId, 'Dr', totals.creditAmount, { remarks: 'Bills clubbed - ' + cheque, ...fc(totals.payableFc) });
  post(posting.gainLossLedgerId, totals.gainLoss > 0 ? 'Cr' : 'Dr', Math.abs(totals.gainLoss), {
    remarks: totals.gainLoss > 0 ? 'Exchange gain' : 'Exchange loss',
  });
  const allocations = lines.map((line) => ({
    ledgerId: line.side === PAYABLE ? payableLedgerId : header.partyLedgerId,
    againstVoucherId: line.voucherId,
    refNo: line.billNo || null,
    refType: 'AGAINST',
    amount: inrOf(line, line.openFc),
    amountFcy: line.openFc,
  }));
  return { details, allocations, jobNo: (lines[0] && lines[0].docketNo) || null, refNo: posting.chqNo, totals };
}
