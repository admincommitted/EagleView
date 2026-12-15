// What the Journal Voucher screen (as on iCAFFE) may save, and what the voucher posts to the books. No database here,
// so the checks and the posting can be run on their own.
//
// A line's amount is typed in the voucher's currency; the books get it in rupees (amount x Ex. Rate).

const AGAINST_REF = 'Against Ref.';
const NEW_REF = 'New Ref.';
const INR = 'INR';
const PAISA = 0.005;
const GSTIN_LENGTH = 15;
const GST_HEADS = ['sgst', 'cgst', 'igst'];

export const JOURNAL_REFERENCE_TYPES = ['None', 'On Account', 'Advance', AGAINST_REF, NEW_REF];
export const JOURNAL_PRINT_OPTIONS = ['Ledger Printer', 'Dot Matrix', 'CR-DR Note'];

const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';
const isOn = (value) => value === true || value === 1 || value === '1' || value === 'true' || value === 'YES';
const text = (value, max) => {
  const trimmed = isBlank(value) ? '' : String(value).trim();
  return max ? trimmed.slice(0, max) : trimmed;
};
const num = (value) => {
  const parsed = parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const round2 = (value) => Math.round(num(value) * 100) / 100;
const round3 = (value) => Math.round(num(value) * 1000) / 1000;
const idOf = (value) => Number(value) || null;
// a day as YYYY-MM-DD, or nothing when it is not a real day of the calendar (30 February)
const dayOf = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  const day = text(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const time = Date.parse(day + 'T00:00:00Z');
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day ? day : '';
};
const needsReference = (line) => [AGAINST_REF, NEW_REF].includes(line.referenceType);

/** The boxes that belong to the voucher as a whole. */
export function cleanJournalHeader(header) {
  const currency = text(header.currency, 3).toUpperCase() || INR;
  return {
    branchCode: text(header.branchCode, 20).toUpperCase(),
    division: text(header.division, 2).toUpperCase(),
    date: dayOf(header.date),
    currency,
    exRate: currency === INR ? 1 : num(header.exRate),
    narration: text(header.narration),
    printOption: JOURNAL_PRINT_OPTIONS.includes(header.printOption) ? header.printOption : JOURNAL_PRINT_OPTIONS[0],
  };
}

/** One line as it is kept with the voucher: only the boxes of the screen, trimmed and as numbers. */
export function cleanJournalLine(line) {
  const isTds = isOn(line.isTds);
  const isGst = isOn(line.isGst);
  const gstin = isGst ? text(line.gstin, GSTIN_LENGTH).toUpperCase() : '';
  const clean = {
    ledgerId: idOf(line.ledgerId),
    amount: round3(line.amount),
    dc: line.dc === 'Cr' ? 'Cr' : 'Dr',
    referenceType: JOURNAL_REFERENCE_TYPES.includes(line.referenceType) ? line.referenceType : 'None',
    referenceNo: text(line.referenceNo),
    againstVoucherId: line.referenceType === AGAINST_REF ? idOf(line.againstVoucherId) : null,
    billDate: dayOf(line.billDate),
    billAmount: round2(line.billAmount),
    isTds: isTds ? 1 : 0,
    tdsPartyName: isTds ? text(line.tdsPartyName, 100) : '',
    tdsPartyAddress: isTds ? text(line.tdsPartyAddress, 250) : '',
    tdsRate: isTds ? num(line.tdsRate) : 0,
    tdsOn: isTds ? round2(line.tdsOn) : 0,
    isGst: isGst ? 1 : 0,
    gstin,
    stateCode: gstin.slice(0, 2),
    sac: isGst ? text(line.sac, 11) : '',
    docketNo: text(line.docketNo, 50),
    costCentreId: idOf(line.costCentreId),
    address: text(line.address, 250),
    narration: text(line.narration),
  };
  for (const head of GST_HEADS) {
    clean[head + 'LedgerId'] = isGst ? idOf(line[head + 'LedgerId']) : null;
    clean[head + 'Rate'] = isGst ? num(line[head + 'Rate']) : 0;
    clean[head + 'Amount'] = isGst ? round2(line[head + 'Amount']) : 0;
  }
  return clean;
}

/** The first thing wrong with one line (a cleaned one), in the order of its boxes; nothing when it can be added. */
export function journalLineProblem(line) {
  if (!line.ledgerId) return 'Select PARTY';
  if (!(line.amount > 0)) return 'Enter Amount';
  if (needsReference(line) && !line.referenceNo) return 'Enter Reference No';
  if (line.referenceNo.length > 50) return 'Reference No can be at most 50 characters';
  if (line.isTds && !line.tdsPartyName) return 'Enter TDS Party Name';
  if (line.isGst) {
    if (line.gstin && line.gstin.length !== GSTIN_LENGTH) return 'GSTIN should be 15 characters';
    for (const head of GST_HEADS) {
      if (line[head + 'Amount'] > 0 && !line[head + 'LedgerId']) return 'Select ' + head.toUpperCase() + ' Account';
    }
    if (!GST_HEADS.some((head) => line[head + 'Amount'] > 0)) return 'GST applicable: enter the GST amount';
  }
  if (line.narration.length > 140) return 'Line Narration can be at most 140 characters';
  return null;
}

const gstOf = (line) => GST_HEADS.reduce((total, head) => total + line[head + 'Amount'], 0);
const rupeesOf = (header, amount) => round2(amount * header.exRate);

/** Dr. total and Cr. total in rupees, the GST of a line on the line's own side. */
export function journalTotalsOf(header, lines) {
  const totalOf = (side) =>
    round2(
      lines
        .filter((line) => line.dc === side)
        .reduce((total, line) => total + rupeesOf(header, line.amount + gstOf(line)), 0),
    );
  return { dr: totalOf('Dr'), cr: totalOf('Cr') };
}

/** The first thing that stops Save / Modify, in the order of the boxes; nothing when the voucher can be saved. */
export function journalVoucherProblem(header, lines) {
  if (!header.branchCode || !header.division) return 'Select Branch';
  if (!header.date) return 'Enter Date';
  if (!(header.exRate > 0)) return 'Ex. Rate cannot be 0';
  if (!lines.length) return 'Nothing to save';
  for (const [index, line] of lines.entries()) {
    const problem = journalLineProblem(line);
    if (problem) return 'Line ' + (index + 1) + ': ' + problem;
  }
  const { dr, cr } = journalTotalsOf(header, lines);
  if (Math.abs(dr - cr) > PAISA) return 'Voucher not balanced';
  if (!header.narration) return 'Enter Narration';
  if (header.narration.length > 500) return 'Narration can be at most 500 characters';
  return null;
}

// what the other screens read from a line: the reference, and the TDS words the TDS Payable screen looks for
const lineRemarks = (line) =>
  [
    needsReference(line) && 'Ref ' + line.referenceNo,
    needsReference(line) && line.billDate && 'dt ' + line.billDate,
    needsReference(line) && line.billAmount > 0 && 'amt ' + line.billAmount,
    line.isTds &&
      [
        'TDS',
        line.tdsRate ? '@' + line.tdsRate + '%' : '',
        line.tdsOn ? 'on ' + line.tdsOn : '',
        '-',
        line.tdsPartyName,
      ]
        .filter(Boolean)
        .join(' '),
    line.docketNo && 'Docket ' + line.docketNo,
    line.narration,
  ]
    .filter(Boolean)
    .join(' ') || null;

/** The Dr / Cr lines and the bill set-offs of a checked voucher. */
export function journalPostingOf(header, lines) {
  const foreign = header.currency !== INR;
  const details = [];
  const allocations = [];
  const post = (ledgerId, dc, amount, remarks, costCentreId) =>
    details.push({
      ledgerId,
      dc,
      amount: rupeesOf(header, amount),
      remarks,
      costCentreId,
      ...(foreign ? { currency: header.currency, amountFcy: amount, roe: header.exRate } : {}),
    });
  for (const line of lines) {
    post(line.ledgerId, line.dc, line.amount, lineRemarks(line), line.costCentreId);
    for (const head of GST_HEADS) {
      if (line[head + 'Amount'] > 0) {
        const words =
          head.toUpperCase() + ' ' + line[head + 'Rate'] + '% on ' + line.amount + (line.sac ? ' SAC ' + line.sac : '');
        post(line[head + 'LedgerId'], line.dc, line[head + 'Amount'], words, line.costCentreId);
      }
    }
    if (line.referenceType === AGAINST_REF) {
      allocations.push({
        ledgerId: line.ledgerId,
        againstVoucherId: line.againstVoucherId,
        refNo: line.referenceNo,
        refType: 'AGAINST',
        amount: rupeesOf(header, line.amount),
      });
    }
  }
  return { details, allocations, jobNo: lines.map((line) => line.docketNo).find(Boolean) || null };
}

/** A journal saved before this screen kept its own boxes: its Dr / Cr lines become the lines of the screen. */
export function journalLinesFromOld(voucher) {
  const first = (voucher.lines || [])[0] || {};
  const foreign = first.currency && first.currency !== INR && num(first.roe) > 0;
  return {
    header: {
      branchCode: text(voucher.branchCode),
      division: text(voucher.division),
      date: dayOf(voucher.date),
      currency: foreign ? first.currency : INR,
      exRate: foreign ? num(first.roe) : 1,
      narration: text(voucher.narration),
    },
    lines: (voucher.lines || []).map((line) => ({
      ledgerId: line.ledgerId,
      amount: foreign ? num(line.amountFcy) : num(line.amount),
      dc: line.dc,
      referenceType: 'None',
      docketNo: text(voucher.jobNo),
      costCentreId: line.costCentreId || null,
      narration: text(line.remarks, 140),
    })),
  };
}
