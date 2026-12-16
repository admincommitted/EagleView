// What the Receipt Voucher and Payment Voucher screens (as on iCAFFE) may save, and what such a voucher posts to the
// books. No database here, so the checks and the posting can be run on their own.
//
// Amount is the money that moved (the cheque); TDS and a short amount are on top of it, so the party is posted with
// Amount + TDS + Short - the same way a bill row reads: Paid + TDS (+ Short) = Due.

export const AGAINST_REF = 'Against Ref.';
const ON_ACCOUNT = 'On Account';
const PDC = 'PDC';
const INR = 'INR';
const PAISA = 0.005;
const GST_HEADS = ['sgst', 'cgst', 'igst'];

export const CASH_SCREENS = {
  receipt: {
    base: 'Receipt',
    partySide: 'Cr',
    bookSide: 'Dr',
    payBy: ['NEFT', 'CHQ-DD'],
    referenceTypes: ['None', ON_ACCOUNT, AGAINST_REF, 'Advance'],
    pending: 'receivable',
  },
  payment: {
    base: 'Payment',
    partySide: 'Dr',
    bookSide: 'Cr',
    payBy: ['NEFT', 'CHQ-DD', PDC, 'Online'],
    referenceTypes: ['None', ON_ACCOUNT, AGAINST_REF, 'Advance', 'TDS Payable', 'Excess Return'],
    pending: 'payable',
  },
};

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
const sumOf = (list, amountOf) => round2(list.reduce((total, item) => total + num(amountOf(item)), 0));

const isForeign = (entry) => Boolean(entry.currency) && entry.currency !== INR;
const billsOf = (entry) => (entry.referenceType === AGAINST_REF ? entry.bills || [] : []);
/** The TDS of a line: the one amount, or the rows of "multiple TDS". */
export const tdsOf = (entry) =>
  entry.isMultiTds ? sumOf(entry.tdsRows || [], (row) => row.amount) : round2(entry.tdsAmount);
const gstOf = (entry) => (entry.bankBill ? sumOf(GST_HEADS, (head) => entry.bankBill[head + 'Amount']) : 0);
/** What a bill is short by when Short Amt is ticked: |Due - (Paid + TDS)|. */
export const shortOf = (bill) =>
  isOn(bill.isShort) ? round2(Math.abs(num(bill.dueAmount) - num(bill.paidAmount) - num(bill.tds))) : 0;

// ---- what is kept of what the screen sends

const cleanBill = (bill) => {
  const clean = {
    voucherId: idOf(bill.voucherId),
    billNo: text(bill.billNo, 80),
    branch: text(bill.branch, 20),
    division: text(bill.division, 10),
    date: dayOf(bill.date),
    billAmount: round2(bill.billAmount),
    dueAmount: round2(bill.dueAmount),
    paidAmount: round2(bill.paidAmount),
    tds: round2(bill.tds),
    isShort: isOn(bill.isShort) ? 1 : 0,
    matchNo: text(bill.matchNo, 20),
    isExcess: isOn(bill.isExcess) ? 1 : 0,
  };
  return { ...clean, shortAmount: shortOf(clean) };
};

const cleanGst = (block, keys) =>
  Object.fromEntries([
    ...keys.map(([key, max]) => [key, text(block[key], max)]),
    ...GST_HEADS.flatMap((head) => [
      [head + 'LedgerId', idOf(block[head + 'LedgerId'])],
      [head + 'Rate', num(block[head + 'Rate'])],
      [head + 'Amount', round2(block[head + 'Amount'])],
    ]),
  ]);
// a window nothing was typed in is not kept
const usedBlock = (block) =>
  block && Object.values(block).some((value) => !isBlank(value) && value !== 0) ? block : null;
const rowsOf = (rows, cleanRow) => (Array.isArray(rows) ? rows.map(cleanRow).filter((row) => row.amount > 0) : []);

const FIXED_DEPOSIT_TEXTS = [
  'fdNo',
  'fdDate',
  'maturityDate',
  'autoRenewal',
  'anyBg',
  'bgExpiryDate',
  'bgParty',
  'bgReference',
];
const FIXED_DEPOSIT_NUMBERS = ['fdAmount', 'fdRate', 'maturityAmount', 'bgAmount'];
const cleanFixedDeposit = (deposit) => ({
  ...Object.fromEntries(FIXED_DEPOSIT_TEXTS.map((key) => [key, text(deposit[key], 50)])),
  ...Object.fromEntries(FIXED_DEPOSIT_NUMBERS.map((key) => [key, num(deposit[key])])),
});

/** One account line as it is kept with the voucher: only the boxes of its screen, trimmed and as numbers. */
export function cleanCashEntry(screen, entry) {
  const config = CASH_SCREENS[screen];
  const referenceType = config.referenceTypes.includes(entry.referenceType) ? entry.referenceType : 'None';
  const isMultiTds = isOn(entry.isMultiTds);
  const tdsRows = isMultiTds
    ? rowsOf(entry.tdsRows, (row) => ({ ledgerId: idOf(row.ledgerId), amount: round2(row.amount) }))
    : [];
  const currency = screen === 'receipt' ? text(entry.currency, 3).toUpperCase() || INR : INR;
  const foreign = currency !== INR;
  const clean = {
    ledgerId: idOf(entry.ledgerId),
    gstin: text(entry.gstin, 20).toUpperCase(),
    state: text(entry.state, 60),
    currency,
    exRate: foreign ? num(entry.exRate) : 1,
    fcAmount: foreign ? round2(entry.fcAmount) : 0,
    amount: foreign ? round2(num(entry.fcAmount) * num(entry.exRate)) : round2(entry.amount),
    referenceType,
    docketNo: text(entry.docketNo, 50),
    tdsOnAmount: screen === 'payment' ? round2(entry.tdsOnAmount) : 0,
    tdsSection: text(entry.tdsSection, 20).toUpperCase(),
    tdsRate: num(entry.tdsRate),
    tdsLedgerId: isMultiTds ? null : idOf(entry.tdsLedgerId),
    tdsParty: text(entry.tdsParty, 100),
    isMultiTds: isMultiTds ? 1 : 0,
    tdsRows,
    bankCharge: round2(entry.bankCharge),
    bankChargeLedgerId: idOf(entry.bankChargeLedgerId),
    bills:
      referenceType === AGAINST_REF && Array.isArray(entry.bills)
        ? entry.bills.map(cleanBill).filter((bill) => bill.paidAmount > 0 || bill.tds > 0)
        : [],
  };
  clean.tdsAmount = isMultiTds ? sumOf(tdsRows, (row) => row.amount) : round2(entry.tdsAmount);
  if (screen === 'receipt' && referenceType === 'Advance')
    clean.advanceGst = usedBlock(cleanGst(entry.advanceGst || {}, []));
  if (screen === 'payment') {
    if (referenceType === 'TDS Payable') {
      const challan = entry.challan || {};
      clean.challan = {
        tdsSection: text(challan.tdsSection, 20).toUpperCase(),
        challanNo: text(challan.challanNo, 10),
        challanDate: dayOf(challan.challanDate),
        bsrCode: text(challan.bsrCode, 10),
      };
    }
    clean.bankBill = usedBlock(
      cleanGst(entry.bankBill || {}, [
        ['billNo', 30],
        ['billDate', 10],
        ['placeOfSupply', 60],
        ['sac', 6],
      ]),
    );
    clean.docketSplit = rowsOf(entry.docketSplit, (row) => ({
      docketNo: text(row.docketNo, 50),
      amount: round2(row.amount),
    }));
    clean.branchSplit = rowsOf(entry.branchSplit, (row) => ({
      branchCode: text(row.branchCode, 20),
      amount: round2(row.amount),
    }));
    clean.fixedDeposit = entry.fixedDeposit ? usedBlock(cleanFixedDeposit(entry.fixedDeposit)) : null;
  }
  return clean;
}

/** The boxes that belong to the voucher as a whole. */
export function cleanCashHeader(screen, header) {
  const config = CASH_SCREENS[screen];
  return {
    branchCode: text(header.branchCode, 20).toUpperCase(),
    division: text(header.division, 2).toUpperCase(),
    date: dayOf(header.date),
    costCentreId: idOf(header.costCentreId),
    bookLedgerId: idOf(header.bookLedgerId),
    referenceNo: text(header.referenceNo),
    payBy: config.payBy.includes(header.payBy) ? header.payBy : '',
    chqNo: text(header.chqNo),
    chqDate: dayOf(header.chqDate),
    invoiceAmount: num(header.invoiceAmount),
    bankName: text(header.bankName),
    shipperName: text(header.shipperName, 100),
    narration: text(header.narration),
    verifiedBy: text(header.verifiedBy),
    verifiedDate: dayOf(header.verifiedDate),
    payTo: screen === 'payment' ? text(header.payTo) : '',
    bankGstin: screen === 'payment' ? text(header.bankGstin, 20).toUpperCase() : '',
  };
}

// ---- the checks

function billsProblem(screen, entry) {
  const bills = billsOf(entry);
  if (!bills.length) return 'Fetch Due Bills and enter the Paid Amt of the bills';
  const seen = new Set();
  for (const bill of bills) {
    const name = bill.billNo || 'this bill';
    const key = bill.voucherId ? 'v' + bill.voucherId : 'r' + bill.billNo.toUpperCase();
    if (seen.has(key)) return 'Bill ' + name + ' is already in the list';
    seen.add(key);
    if (bill.isShort && bill.isExcess) return 'Short Amt and Excess Payment cannot both be ticked (bill ' + name + ')';
    if (bill.paidAmount + bill.tds - bill.dueAmount > PAISA && !bill.isExcess)
      return 'Paid Amt cannot be more than Due Amt (bill ' + name + ')';
  }
  const tds = tdsOf(entry);
  const billTds = sumOf(bills, (bill) => bill.tds);
  if (sumOf(bills, (bill) => bill.paidAmount) - entry.amount > PAISA)
    return 'Total of the bills cannot be more than the Amount';
  if (billTds - tds > PAISA) return 'TDS of the bills cannot be more than the TDS Amt';
  if (screen === 'payment' && Math.abs(tds - billTds) > PAISA) return 'TDS Balance should be zero';
  return null;
}

function gstBlockProblem(block, needsPlace) {
  if (!block) return null;
  for (const head of GST_HEADS) {
    if (block[head + 'Amount'] > 0 && !block[head + 'LedgerId']) return 'Select ' + head.toUpperCase() + ' Account';
  }
  if (needsPlace && !block.placeOfSupply && GST_HEADS.some((head) => block[head + 'Amount'] > 0))
    return 'Select Place of Supply';
  return null;
}

const splitProblem = (rows, amount, name) =>
  rows && rows.length && Math.abs(sumOf(rows, (row) => row.amount) - amount) > PAISA
    ? name + ' amounts should add up to the Amount'
    : null;

/** The first thing wrong with one account line (a cleaned one), in the order of its boxes; nothing when it can be added. */
export function cashEntryProblem(screen, entry) {
  if (!entry.ledgerId) return 'Select Account';
  if (isForeign(entry) && !(entry.exRate > 0)) return 'Ex. Rate cannot be 0';
  if (!(entry.amount > 0)) return 'Enter Amount';
  const tds = tdsOf(entry);
  if (entry.isMultiTds) {
    if (entry.tdsRows.some((row) => !row.ledgerId)) return 'Select TDS Account';
  } else if (tds > 0 && !entry.tdsLedgerId) {
    return 'Select TDS Account';
  }
  if (tds > 0 && tds >= entry.amount) return 'TDS Amt should be less than Amount';
  if (entry.bankCharge > 0 && !entry.bankChargeLedgerId) return 'Select Bank Charge A/C';
  if (screen === 'receipt' && tds > 0 && entry.referenceType === ON_ACCOUNT)
    return 'TDS not attached with on account voucher';
  if (entry.referenceType === AGAINST_REF) {
    const problem = billsProblem(screen, entry);
    if (problem) return problem;
  }
  return (
    gstBlockProblem(entry.advanceGst, false) ||
    gstBlockProblem(entry.bankBill, true) ||
    splitProblem(entry.docketSplit, entry.amount, 'Docket-wise') ||
    splitProblem(entry.branchSplit, entry.amount, 'Branch-wise')
  );
}

/** Book Total, Total TDS, Total Paid, TDS Balance and Receipt / Payment Balance, as the screen shows them. */
export function cashTotalsOf(screen, entries) {
  const amount = sumOf(entries, (entry) => entry.amount);
  const charges = sumOf(entries, (entry) => entry.bankCharge);
  const totalTds = sumOf(entries, tdsOf);
  const bills = entries.flatMap(billsOf);
  const totalPaid = sumOf(bills, (bill) => bill.paidAmount);
  return {
    bookTotal: screen === 'receipt' ? round2(amount - charges) : round2(amount + charges + sumOf(entries, gstOf)),
    totalTds,
    totalPaid,
    tdsBalance: round2(totalTds - sumOf(bills, (bill) => bill.tds)),
    balance: round2(amount - totalPaid),
  };
}

/**
 * The first thing that stops Save / Modify, in the order of the boxes; nothing when the voucher can be saved.
 * `today` is the server's day; `bookIsCash` says the book is a cash book, which asks for no cheque details.
 */
export function cashVoucherProblem(screen, header, entries, { today, bookIsCash }) {
  if (!header.branchCode || !header.division) return 'Select Branch';
  if (!header.date) return 'Enter Date';
  const isPostDated = screen === 'payment' && header.payBy === PDC;
  if (header.date > today && !isPostDated) return 'Date cannot be after today';
  if (!header.bookLedgerId) return 'Select Cash/Bank Book';
  if (header.referenceNo.length > 50) return 'Reference No can be at most 50 characters';
  if (!entries.length) return 'Nothing to save';
  for (const [index, entry] of entries.entries()) {
    const problem = cashEntryProblem(screen, entry);
    if (problem) return 'Line ' + (index + 1) + ': ' + problem;
    if (entry.ledgerId === header.bookLedgerId)
      return 'Line ' + (index + 1) + ': Account cannot be the Cash/Bank Book itself';
  }
  if (!bookIsCash) {
    if (!header.payBy) return 'Select Payment By';
    if (!header.chqNo) return 'Enter CHQ/DD No';
    if (!header.chqDate) return 'Enter a valid CHQ/DD Date';
  }
  if (header.chqNo.length > 25) return 'CHQ/DD No can be at most 25 characters';
  const totals = cashTotalsOf(screen, entries);
  if (!(totals.bookTotal > 0)) return 'Bank Charge cannot be more than the Amount';
  if (header.invoiceAmount > 0) {
    const total = round2(sumOf(entries, (entry) => entry.amount) + totals.totalTds);
    if (header.invoiceAmount - total > PAISA) return 'Invoice Amount greater than total amount';
    if (total - header.invoiceAmount > PAISA) return 'Invoice Amount less than total amount';
  }
  if (header.bankName.length > 50) return 'Bank Name can be at most 50 characters';
  if (header.payTo.length > 50) return 'Pay To can be at most 50 characters';
  if (!header.narration) return 'Enter Narration';
  if (header.narration.length > 500) return 'Narration can be at most 500 characters';
  if (header.verifiedBy.length > 15) return 'Verified By can be at most 15 characters';
  if (header.verifiedDate && header.verifiedDate > today) return 'Verified Date cannot be after today';
  return null;
}

// ---- what the voucher posts

const tdsLinesOf = (entry) =>
  entry.isMultiTds
    ? entry.tdsRows
    : entry.tdsAmount > 0
      ? [{ ledgerId: entry.tdsLedgerId, amount: entry.tdsAmount }]
      : [];
// the TDS Payable screen reads the section from these words
const tdsRemarks = (entry, partyName) =>
  ['TDS', entry.tdsSection, entry.tdsRate ? '@' + entry.tdsRate + '%' : '', '-', partyName].filter(Boolean).join(' ');

/**
 * The Dr / Cr lines and the bill set-offs of a checked voucher. `nameOf(ledgerId)` gives an account's name for the
 * line remarks; `shortLedgerId` is the account a short amount is written off to.
 */
export function cashPostingOf(screen, header, entries, { nameOf, shortLedgerId }) {
  const { partySide, bookSide } = CASH_SCREENS[screen];
  const details = [];
  const allocations = [];
  const memo = [header.payBy, header.chqNo && 'No ' + header.chqNo].filter(Boolean).join(' ');
  for (const entry of entries) {
    const partyName = nameOf(entry.ledgerId);
    const bills = billsOf(entry);
    const short = sumOf(bills, shortOf);
    const foreign = isForeign(entry) ? { currency: entry.currency, amountFcy: entry.fcAmount, roe: entry.exRate } : {};
    details.push({
      ledgerId: entry.ledgerId,
      dc: partySide,
      amount: round2(entry.amount + tdsOf(entry) + short),
      remarks: [memo, entry.docketNo && 'Docket ' + entry.docketNo].filter(Boolean).join(' ') || null,
      costCentreId: header.costCentreId,
      ...foreign,
    });
    for (const tds of tdsLinesOf(entry))
      details.push({ ledgerId: tds.ledgerId, dc: bookSide, amount: tds.amount, remarks: tdsRemarks(entry, partyName) });
    if (short > 0)
      details.push({ ledgerId: shortLedgerId, dc: bookSide, amount: short, remarks: 'Short amount - ' + partyName });
    if (entry.bankCharge > 0)
      details.push({ ledgerId: entry.bankChargeLedgerId, dc: 'Dr', amount: entry.bankCharge, remarks: 'Bank charges' });
    for (const head of entry.bankBill ? GST_HEADS : []) {
      const amount = entry.bankBill[head + 'Amount'];
      if (amount > 0) {
        details.push({
          ledgerId: entry.bankBill[head + 'LedgerId'],
          dc: 'Dr',
          amount,
          remarks: head.toUpperCase() + ' ' + entry.bankBill[head + 'Rate'] + '% on bank bill ' + entry.bankBill.billNo,
        });
      }
    }
    for (const bill of bills) {
      // a bill is never set off by more than is due; what is paid above it stays on account
      const amount = round2(Math.min(bill.paidAmount + bill.tds + shortOf(bill), bill.dueAmount));
      if (amount > 0)
        allocations.push({
          ledgerId: entry.ledgerId,
          againstVoucherId: bill.voucherId,
          refNo: bill.billNo || null,
          refType: 'AGAINST',
          amount,
        });
    }
  }
  details.push({
    ledgerId: header.bookLedgerId,
    dc: bookSide,
    amount: cashTotalsOf(screen, entries).bookTotal,
    remarks: [memo, header.bankName].filter(Boolean).join(' ') || null,
    costCentreId: header.costCentreId,
  });
  const docket = entries
    .map((entry) => entry.docketNo || (entry.docketSplit && entry.docketSplit[0] && entry.docketSplit[0].docketNo))
    .find(Boolean);
  return { details, allocations, jobNo: docket || null };
}

// ---- TDS rate of an account

/**
 * The TDS rate the Payment Voucher starts with for an account on a date: a certificate of the account (Ledger Account
 * > Exempt TDS) that covers the date, else the rate of its section in the TDS Schedule - Rate (HUF) for a HUF, and the
 * no-PAN rate when the account has no PAN. The limits of the section come back as a note; the box stays open.
 */
export function tdsRateFor({ ledger, natures, date }) {
  if (!ledger || !isOn(ledger.isTdsApplicable) || !Number(ledger.tdsNatureId))
    return { rate: 0, note: 'Apply TDS is not ticked for this account' };
  const nature = (natures || []).find((row) => Number(row.id) === Number(ledger.tdsNatureId));
  if (!nature) return { rate: 0, note: 'The TDS Section of this account is not in the TDS Schedule' };
  const answer = { section: nature.section, natureId: nature.id };
  if (
    (nature.effectiveFrom && date < dayOf(nature.effectiveFrom)) ||
    (nature.effectiveTo && date > dayOf(nature.effectiveTo))
  ) {
    return { ...answer, rate: 0, note: 'Section ' + nature.section + ' is not in force on this date' };
  }
  const certificate = (isOn(ledger.isTdsExempt) ? ledger.tdsExemptions || [] : []).find(
    (row) =>
      Number(row.tdsNatureId) === Number(nature.id) && dayOf(row.effectFrom) <= date && date <= dayOf(row.effectTo),
  );
  if (certificate)
    return {
      ...answer,
      rate: num(certificate.rate),
      note: 'Certificate ' + (certificate.certNo || '') + ' till ' + dayOf(certificate.effectTo),
    };
  const sectionRate =
    ledger.deducteeType === 'HUF' && !isBlank(nature.rateHuf) ? num(nature.rateHuf) : num(nature.rate);
  const hasPan = !isBlank(ledger.pan);
  const rate = hasPan ? sectionRate : Math.max(sectionRate, num(nature.rateWithoutPan));
  const limits = [
    num(nature.invoiceLimit) && 'Invoice Limit ' + num(nature.invoiceLimit),
    num(nature.cutOffAmount) && 'Cut Off Amt ' + num(nature.cutOffAmount),
  ];
  return { ...answer, rate, note: [hasPan ? '' : 'No PAN on the account', ...limits].filter(Boolean).join(', ') };
}

// ---- a voucher made on the earlier screen

const OLD_CHEQUE = /^(cheque|dd)\b/i;

/**
 * A receipt / payment saved before this screen kept its own boxes: they are read back from its Dr / Cr lines (the
 * book line, each party with its "TDS - party" and "Bank charges" lines) and its set-offs. Nothing comes back when
 * the lines do not fit - such a voucher is only shown.
 */
export function cashEntriesFromLines(screen, voucher) {
  const { partySide, bookSide, payBy } = CASH_SCREENS[screen];
  const lines = (voucher.lines || []).map((line) => ({
    ...line,
    amount: num(line.amount),
    remarks: text(line.remarks),
  }));
  const isCharge = (line) => line.dc === 'Dr' && /^bank charges/i.test(line.remarks);
  const isTds = (line) => line.dc === bookSide && /^TDS\b/i.test(line.remarks);
  const largestFirst = (first, second) => second.amount - first.amount;
  const bookLines = lines.filter((line) => line.dc === bookSide && !isTds(line));
  const book =
    bookLines.filter((line) => /bank|cash/i.test(line.groupName || '')).sort(largestFirst)[0] ||
    bookLines.sort(largestFirst)[0];
  if (!book) return null;
  const parties = lines.filter((line) => line !== book && line.dc === partySide && !isCharge(line));
  const tdsLines = lines.filter((line) => line !== book && isTds(line));
  const charges = lines.filter((line) => line !== book && isCharge(line));
  if (!parties.length || parties.length + tdsLines.length + charges.length + 1 !== lines.length) return null;

  const entries = parties.map((line) => ({
    ledgerId: line.ledgerId,
    currency: line.currency || INR,
    exRate: num(line.roe) || 1,
    fcAmount: num(line.amountFcy),
    amount: line.amount,
    referenceType: 'None',
    docketNo: text(voucher.jobNo),
    tdsAmount: 0,
    bankCharge: 0,
    bills: [],
  }));
  const entryOfParty = (name) =>
    entries[parties.findIndex((line) => text(line.ledgerName).toLowerCase() === name)] || entries[0];
  for (const tds of tdsLines) {
    const entry = entryOfParty(
      tds.remarks
        .replace(/^TDS.*? - /i, '')
        .trim()
        .toLowerCase(),
    );
    entry.tdsLedgerId = tds.ledgerId;
    entry.tdsAmount = round2(entry.tdsAmount + tds.amount);
  }
  for (const charge of charges) {
    entries[0].bankChargeLedgerId = charge.ledgerId;
    entries[0].bankCharge = round2(entries[0].bankCharge + charge.amount);
  }
  for (const allocation of voucher.allocations || []) {
    const entry = entries.find((item) => Number(item.ledgerId) === Number(allocation.ledgerId));
    if (!entry || !(allocation.againstVoucherId || allocation.refNo)) continue;
    const amount = num(allocation.amount);
    entry.referenceType = AGAINST_REF;
    entry.bills.push({
      voucherId: allocation.againstVoucherId,
      billNo: allocation.refNo || allocation.againstNo,
      date: allocation.againstDate,
      billAmount: amount,
      dueAmount: amount,
      paidAmount: amount,
      tds: 0,
    });
  }
  for (const entry of entries) {
    // the earlier screen took the party's amount with the TDS in it: here the amount is the money, the TDS beside it
    let tdsLeft = entry.tdsAmount;
    entry.amount = round2(entry.amount - entry.tdsAmount);
    if (isForeign(entry)) entry.fcAmount = entry.exRate ? round2(entry.amount / entry.exRate) : entry.fcAmount;
    for (const bill of entry.bills) {
      bill.tds = round2(Math.min(tdsLeft, bill.paidAmount));
      bill.paidAmount = round2(bill.paidAmount - bill.tds);
      tdsLeft = round2(tdsLeft - bill.tds);
    }
  }
  const day = dayOf(voucher.date);
  const cheque = OLD_CHEQUE.test(book.remarks) ? 'CHQ-DD' : payBy[0];
  return {
    header: {
      branchCode: text(voucher.branchCode),
      division: text(voucher.division),
      date: day,
      costCentreId: book.costCentreId || null,
      bookLedgerId: book.ledgerId,
      payBy: voucher.refNo ? cheque : '',
      chqNo: text(voucher.refNo),
      chqDate: voucher.refNo ? day : '',
      narration: text(voucher.narration),
    },
    entries,
  };
}
