// What the four purchase screens (as on iCAFFE) may save - Trade Invoice, Non Trade Invoice and their Reverse Charges
// versions, each with its Credit Note tab - and what such a bill posts to the books. No database here, so the checks
// and the posting can be run on their own.
//
// A Trade Invoice is charge-wise (a charge of GST Charges against a docket, Pay. or Rec.); a Non Trade Invoice is
// ledger-wise (an expense account with its own GST accounts). Under reverse charge the vendor is paid without the GST:
// the tax is booked as input credit and as a liability at the same time.

const INR = 'INR';
const PAISA = 0.005;
const GST_HEADS = ['sgst', 'cgst', 'igst'];
const SEZ_WITHOUT_PAYMENT = 'SEZ supplies without payment';

export const PURCHASE_SCREENS = {
  trade: { title: 'Trade Invoice', isTrade: true, isRcm: false },
  tradercm: { title: 'Trade Invoice (Reverse Charges)', isTrade: true, isRcm: true },
  nontrade: { title: 'Non Trade Invoice', isTrade: false, isRcm: false },
  nontradercm: { title: 'Non Trade Invoice (Reverse Charges)', isTrade: false, isRcm: true },
};
export const SEZ_TYPES = ['SEZ supplies with payment', SEZ_WITHOUT_PAYMENT];
export const CHARGE_BASES = ['Gross Weight', 'Chargeable Weight', 'CBM', 'Container', 'Packages'];
export const CATEGORIES = ['Company', 'Branch', 'Division'];
export const CREDIT_NOTE = 'cn';
export const BILL = 'bill';

const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';
const isOn = (value) => value === true || value === 1 || value === '1' || value === 'true';
const flag = (value) => (isOn(value) ? 1 : 0);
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
const flipped = (dc) => (dc === 'Dr' ? 'Cr' : 'Dr');

// ---- what is kept of what the screen sends

const cleanTds = (tds) => ({
  ledgerId: idOf(tds.ledgerId),
  onAmount: round2(tds.onAmount),
  rate: num(tds.rate),
  amount: round2(tds.amount),
});

/** The boxes that belong to the bill as a whole. `kind` is 'bill' or 'cn' (the Credit Note tab). */
export function cleanPurchaseHeader(screen, kind, header) {
  const isCreditNote = kind === CREDIT_NOTE;
  const tds = Array.isArray(header.tds) ? header.tds : [];
  const hasTds2 = isOn(header.hasTds2);
  const isTradeBill = PURCHASE_SCREENS[screen].isTrade && !isCreditNote;
  return {
    branchCode: text(header.branchCode, 20).toUpperCase(),
    division: text(header.division, 2).toUpperCase(),
    date: dayOf(header.date),
    partyLedgerId: idOf(header.partyLedgerId),
    address: text(header.address, 250),
    partyGstin: text(header.partyGstin, 15).toUpperCase(),
    stateName: text(header.stateName, 35),
    stateCode: text(header.stateCode, 2),
    invoiceNo: text(header.invoiceNo),
    invoiceDate: dayOf(header.invoiceDate),
    dueDate: isCreditNote ? '' : dayOf(header.dueDate),
    costCentreId: idOf(header.costCentreId),
    sez: oneOf(SEZ_TYPES, header.sez),
    invoiceAmount: isTradeBill ? num(header.invoiceAmount) : 0,
    discount: isTradeBill ? round2(header.discount) : 0,
    tdsReceivable: cleanTds((isTradeBill && header.tdsReceivable) || {}),
    isWithoutPrevious: isCreditNote ? flag(header.isWithoutPrevious) : 0,
    previousVoucherId: isCreditNote && !isOn(header.isWithoutPrevious) ? idOf(header.previousVoucherId) : null,
    previousInvoiceNo: isCreditNote ? text(header.previousInvoiceNo, 80) : '',
    previousInvoiceDate: isCreditNote ? dayOf(header.previousInvoiceDate) : '',
    performaNo: isCreditNote ? text(header.performaNo, 20) : '',
    tds: [cleanTds(tds[0] || {}), ...(hasTds2 ? [cleanTds(tds[1] || {})] : [])],
    hasTds2: hasTds2 ? 1 : 0,
    narration: text(header.narration),
    verifiedBy: text(header.verifiedBy),
    verifiedDate: dayOf(header.verifiedDate),
    isRoundOff: flag(header.isRoundOff),
  };
}

const gstAmounts = (line) =>
  Object.fromEntries(GST_HEADS.map((head) => [head + 'Amount', round2(line[head + 'Amount'])]));
const gstLedgers = (line, suffix) =>
  Object.fromEntries(GST_HEADS.map((head) => [head + suffix, idOf(line[head + suffix])]));

function cleanTradeLine(kind, line) {
  const currency = text(line.currency, 3).toUpperCase() || INR;
  const exRate = currency === INR ? 1 : num(line.exRate);
  const quantity = num(line.quantity);
  const rate = num(line.rate);
  const isMaster = isOn(line.isMaster);
  return {
    chargeKind: oneOf(['Service', 'Other'], line.chargeKind, 'Service'),
    payRec: kind === CREDIT_NOTE ? 'Pay' : oneOf(['Pay', 'Rec'], line.payRec, 'Pay'),
    chargeName: text(line.chargeName, 100),
    ledgerId: idOf(line.ledgerId),
    sac: text(line.sac, 6),
    placeOfSupply: text(line.placeOfSupply, 60),
    unit: text(line.unit, 6),
    currency,
    exRate,
    quantity,
    rate,
    amount: round2(quantity * rate * exRate),
    fcAmount: currency === INR ? 0 : round2(quantity * rate),
    isFc: currency === INR ? 0 : flag(line.isFc),
    isHold: kind === CREDIT_NOTE ? 0 : flag(line.isHold),
    gstRate: num(line.gstRate),
    ...gstAmounts(line),
    ...gstLedgers(line, 'LedgerId'),
    isMaster: isMaster ? 1 : 0,
    isHbl: flag(line.isHbl),
    basis: isMaster ? oneOf(CHARGE_BASES, line.basis) : '',
    category: oneOf(CATEGORIES, line.category, 'Company'),
    brDiv: text(line.brDiv, 30),
    docketNo: text(line.docketNo, 50),
    narration: text(line.narration),
    costCentreId: idOf(line.costCentreId),
  };
}

function cleanNonTradeLine(screen, line) {
  const quantity = num(line.quantity);
  const rate = round2(line.rate);
  return {
    itemName: text(line.itemName, 50),
    ledgerId: idOf(line.ledgerId),
    sac: text(line.sac, 6),
    quantity,
    rate,
    amount: round2(quantity * rate),
    placeOfSupply: text(line.placeOfSupply, 60),
    docketNo: text(line.docketNo, 50),
    costCentreId: idOf(line.costCentreId),
    ...Object.fromEntries(GST_HEADS.map((head) => [head + 'Rate', num(line[head + 'Rate'])])),
    ...gstAmounts(line),
    ...gstLedgers(line, 'LedgerId'),
    ...(PURCHASE_SCREENS[screen].isRcm ? gstLedgers(line, 'OutLedgerId') : {}),
  };
}

/** One line as it is kept with the bill: only the boxes of its screen, trimmed and as numbers. */
export const cleanPurchaseLine = (screen, kind, line) =>
  PURCHASE_SCREENS[screen].isTrade ? cleanTradeLine(kind, line) : cleanNonTradeLine(screen, line);

// ---- the checks

/** The first thing wrong with one line (a cleaned one), in the order of its boxes; nothing when it can be added. */
export function purchaseLineProblem(screen, line) {
  const { isTrade, isRcm } = PURCHASE_SCREENS[screen];
  if (isTrade) {
    if (!line.chargeName) return 'Select Charge';
    if (!line.ledgerId) return 'Charge ' + line.chargeName + ' has no Expense Head - set it in GST Charges';
    if (!(line.exRate > 0)) return 'Ex.Rate cannot be 0';
  } else if (!line.ledgerId) {
    return 'Select Account Name';
  }
  if (!(line.quantity > 0)) return 'Enter Quantity';
  if (!(line.rate > 0)) return 'Enter Rate';
  if (isTrade) {
    if (line.isMaster && !line.basis) return 'Select Basis';
    if (!line.docketNo) return 'Select Docket No';
    if (line.narration.length > 250) return 'Charge Narration can be at most 250 characters';
    return null;
  }
  for (const head of GST_HEADS) {
    if (!(line[head + 'Amount'] > 0)) continue;
    const name = head.toUpperCase();
    if (!line[head + 'LedgerId']) return 'Select ' + name + ' (Input) Account';
    if (isRcm && !line[head + 'OutLedgerId']) return 'Select ' + name + ' (Output) Account';
  }
  return null;
}

const signOf = (line) => (line.payRec === 'Rec' ? -1 : 1);

/**
 * SGST / CGST / IGST, Total, the TDS, Round off Amt and Grand Total, as the screen shows them. A Rec. line counts
 * against the bill. Under reverse charge the Total is without the GST.
 * Grand Total = Total - Discount - TDS - 2nd TDS + TDS Receivable.
 */
export function purchaseTotalsOf(screen, header, lines) {
  const sumOf = (amountOf) => round2(lines.reduce((total, line) => total + signOf(line) * amountOf(line), 0));
  const taxable = sumOf((line) => line.amount);
  const [sgst, cgst, igst] = GST_HEADS.map((head) => sumOf((line) => line[head + 'Amount']));
  const gst = round2(sgst + cgst + igst);
  const total = PURCHASE_SCREENS[screen].isRcm ? taxable : round2(taxable + gst);
  const tds1 = header.tds[0].amount;
  const tds2 = header.hasTds2 ? header.tds[1].amount : 0;
  const discount = header.discount || 0;
  // the vendor keeps back TDS on what it owes us (a Rec. line): that much more is payable to it
  const tdsReceivable = header.tdsReceivable ? header.tdsReceivable.amount : 0;
  const beforeRounding = round2(total - discount - tds1 - tds2 + tdsReceivable);
  const grandTotal = header.isRoundOff ? Math.round(beforeRounding) : beforeRounding;
  return {
    discount,
    tdsReceivable,
    taxable,
    sgst,
    cgst,
    igst,
    gst,
    total,
    tds1,
    tds2,
    roundOff: round2(grandTotal - beforeRounding),
    grandTotal,
  };
}

/**
 * The first thing that stops Save / Modify, in the order of the boxes; nothing when the bill can be saved. `party`
 * says what the picked account is ({ isCreditor, isUnregistered }); `previousLeft` is what is still open on the
 * previous invoice of a credit note.
 */
export function purchaseVoucherProblem(screen, kind, header, lines, { today, party, previousLeft }) {
  const { isTrade, isRcm } = PURCHASE_SCREENS[screen];
  const isCreditNote = kind === CREDIT_NOTE;
  if (!header.date) return 'Enter Date';
  if (header.date > today) return 'Date cannot be after today';
  if (!header.branchCode || !header.division) return 'Select Branch';
  if (!header.partyLedgerId) return 'Select Party';
  if (!party || !party.isCreditor) return 'You have selected other than Creditor Account';
  if (party.isUnregistered && !isRcm) return 'You have selected Un-Registered Vendor. Please select RCM to book.';
  if (!header.address) return 'Select Address';
  if (!header.invoiceNo) return 'Enter Invoice No';
  if (header.invoiceNo.length > 16) return 'Invoice No can be at most 16 characters';
  if (!header.invoiceDate) return 'Enter Invoice Date';
  if (header.invoiceDate > today) return 'Invoice Date cannot be after today';
  if (!isCreditNote && !header.dueDate) return 'Enter Due Date';
  if (isCreditNote && !header.isWithoutPrevious && !header.previousVoucherId) return 'Select Previous Invoice No';
  if (!lines.length) return 'Nothing to save';
  for (const [index, line] of lines.entries()) {
    const problem = purchaseLineProblem(screen, line);
    if (problem) return 'Line ' + (index + 1) + ': ' + problem;
  }
  const totals = purchaseTotalsOf(screen, header, lines);
  if (!(totals.total > 0)) return 'Total should be more than zero';
  if (header.invoiceAmount > 0) {
    if (header.invoiceAmount - totals.total > PAISA) return 'Invoice Amount greater than total amount';
    if (totals.total - header.invoiceAmount > PAISA) return 'Invoice Amount less than total amount';
  }
  for (const [index, tds] of header.tds.entries()) {
    const name = index ? '2nd TDS' : 'TDS';
    if (tds.amount > 0 && !tds.ledgerId) return name + ': select TDS Account';
    if (tds.amount < 0 || tds.amount >= totals.total) return name + ' Amount should be less than the Total';
  }
  if (totals.discount < 0 || (totals.discount > 0 && totals.discount >= totals.total)) {
    return 'Discount should be less than the Total';
  }
  if (totals.tdsReceivable < 0) return 'TDS Receivable Amount cannot be less than zero';
  if (totals.tdsReceivable > 0 && !header.tdsReceivable.ledgerId) return 'TDS Receivable: select Account';
  if (!(totals.grandTotal > 0)) return 'Grand Total should be more than zero';
  if (isCreditNote && header.previousVoucherId && totals.grandTotal - previousLeft > PAISA) {
    return 'Credit Note total cannot be more than the Previous Invoice total';
  }
  if (!header.narration) return 'Enter Narration';
  if (header.narration.length > (isCreditNote && !isTrade ? 1000 : 250)) return 'Narration is too long';
  if (header.verifiedBy.length > 50) return 'Verified By can be at most 50 characters';
  if (header.verifiedDate && header.verifiedDate > today) return 'On Date cannot be after today';
  return null;
}

// ---- what the bill posts

// A bill wholly in one foreign currency: its Grand Total in that currency and the rate it works out to, kept on the
// vendor's line so a remittance can settle the bill in the currency. Nothing for a rupee bill or mixed currencies.
function foreignTotalOf(lines, totals) {
  const currencies = [...new Set(lines.map((line) => line.currency || INR))];
  if (currencies.length !== 1 || currencies[0] === INR) return {};
  const taxableFc = round2(lines.reduce((sum, line) => sum + signOf(line) * line.fcAmount, 0));
  if (!(taxableFc > 0) || !(totals.taxable > 0)) return {};
  const rate = totals.taxable / taxableFc;
  return {
    currency: currencies[0],
    roe: Math.round(rate * 10000) / 10000,
    amountFcy: round2(totals.grandTotal / rate),
  };
}

/**
 * The Dr / Cr lines and (for a credit note) the set-off against the previous invoice. `tax` holds the standard tax
 * accounts ({ inputSgst, inputCgst, inputIgst, rcmInput, rcmPayable, roundOff, discount - the account a Discount is
 * credited to, needed only when one is typed }); `partyName` goes in the TDS remarks.
 *
 *   bill:            expense Dr | input GST Dr | TDS Cr | TDS receivable Dr | Discount Cr | vendor Cr (Grand Total)
 *   reverse charge:  expense Dr | input GST Dr | GST liability Cr | TDS Cr | vendor Cr (without the GST)
 *   credit note:     the same lines with Dr and Cr the other way round
 */
export function purchasePostingOf(screen, kind, header, lines, { tax, partyName }) {
  const { isTrade, isRcm } = PURCHASE_SCREENS[screen];
  const isCreditNote = kind === CREDIT_NOTE;
  const totals = purchaseTotalsOf(screen, header, lines);
  const details = [];
  // a negative amount goes on the other side (a Rec. line, a negative round off)
  const post = (ledgerId, dc, amount, rest = {}) => {
    if (!round2(amount)) return;
    details.push({ ledgerId, dc: amount < 0 ? flipped(dc) : dc, amount: round2(Math.abs(amount)), ...rest });
  };
  const gstByLedger = new Map();
  const liabilityByLedger = new Map();
  const collect = (map, ledgerId, amount) => map.set(ledgerId, round2((map.get(ledgerId) || 0) + amount));
  for (const line of lines) {
    const sign = signOf(line);
    const words = isTrade
      ? [
          line.payRec === 'Rec' && 'Rec',
          line.chargeName,
          line.sac && 'SAC ' + line.sac,
          'Docket ' + line.docketNo,
          line.narration,
        ]
      : [line.itemName, line.sac && 'SAC ' + line.sac, line.docketNo && 'Docket ' + line.docketNo];
    post(line.ledgerId, 'Dr', sign * line.amount, {
      remarks: words.filter(Boolean).join(' ') || null,
      costCentreId: line.costCentreId || header.costCentreId,
      ...(line.currency && line.currency !== INR
        ? { currency: line.currency, amountFcy: line.fcAmount, roe: line.exRate }
        : {}),
    });
    for (const head of GST_HEADS) {
      const amount = sign * line[head + 'Amount'];
      if (!amount) continue;
      const standard = tax['input' + head[0].toUpperCase() + head.slice(1)];
      // a Trade Invoice under reverse charge keeps to the two RCM accounts; a charge / item may name its own input head
      collect(gstByLedger, isTrade && isRcm ? tax.rcmInput : line[head + 'LedgerId'] || standard, amount);
      if (isRcm) collect(liabilityByLedger, isTrade ? tax.rcmPayable : line[head + 'OutLedgerId'], amount);
    }
  }
  for (const [ledgerId, amount] of gstByLedger)
    post(ledgerId, 'Dr', amount, { remarks: isRcm ? 'GST under reverse charge' : 'Input GST' });
  for (const [ledgerId, amount] of liabilityByLedger)
    post(ledgerId, 'Cr', amount, { remarks: 'GST payable under reverse charge' });
  header.tds.forEach((tds, index) => {
    const words = [
      'TDS',
      tds.rate ? '@' + tds.rate + '%' : '',
      tds.onAmount ? 'on ' + tds.onAmount : '',
      '-',
      partyName,
      index ? '(2nd TDS)' : '',
    ];
    post(tds.ledgerId, 'Cr', tds.amount, { remarks: words.filter(Boolean).join(' ') });
  });
  post(header.tdsReceivable.ledgerId, 'Dr', totals.tdsReceivable, {
    remarks:
      'TDS receivable' + (header.tdsReceivable.rate ? ' @' + header.tdsReceivable.rate + '%' : '') + ' - ' + partyName,
  });
  post(tax.discount, 'Cr', totals.discount, { remarks: 'Discount on bill ' + header.invoiceNo });
  post(tax.roundOff, 'Dr', totals.roundOff, { remarks: 'Round off' });
  post(header.partyLedgerId, 'Cr', totals.grandTotal, {
    remarks: (isCreditNote ? 'Credit note ' : 'Bill ') + header.invoiceNo,
    ...foreignTotalOf(lines, totals),
  });
  const allocations =
    isCreditNote && header.previousVoucherId
      ? [
          {
            ledgerId: header.partyLedgerId,
            againstVoucherId: header.previousVoucherId,
            refNo: header.previousInvoiceNo || null,
            refType: 'AGAINST',
            amount: totals.grandTotal,
          },
        ]
      : [];
  return {
    details: isCreditNote ? details.map((line) => ({ ...line, dc: flipped(line.dc) })) : details,
    allocations,
    jobNo: lines.map((line) => line.docketNo).find(Boolean) || null,
    totals,
  };
}

/** The row the bill keeps in AccPurchaseInfo: what the registers, the payment hold and the credit notes read. */
export function purchaseInfoOf(screen, kind, header, lines, totals) {
  const isHeld = kind === BILL && lines.some((line) => line.isHold);
  return {
    kind,
    desk: screen,
    billNo: header.invoiceNo,
    billDate: header.invoiceDate,
    dueDate: header.dueDate || null,
    isSez: header.sez ? 1 : 0,
    sezType: header.sez ? (header.sez === SEZ_WITHOUT_PAYMENT ? 'lut' : 'igst') : null,
    tds1Amount: totals.tds1 || null,
    tds2Amount: totals.tds2 || null,
    againstVoucherId: kind === CREDIT_NOTE ? header.previousVoucherId : null,
    holdPayment: isHeld ? 1 : 0,
    holdReason: isHeld ? 'Hold Payment ticked on the bill' : null,
  };
}

/**
 * The GST of a Trade Invoice line from the GST rate of its charge: IGST outside our own state (and for an SEZ supply
 * with payment), half each to CGST and SGST inside it; nothing for an unregistered vendor on the plain Trade Invoice or
 * an SEZ supply without payment.
 */
export function tradeGstOf({ amount, gstRate, isRcm, isUnregistered, sez, partyStateCode, ownStateCode }) {
  const nothing = { sgstAmount: 0, cgstAmount: 0, igstAmount: 0 };
  if ((isUnregistered && !isRcm) || sez === SEZ_WITHOUT_PAYMENT) return nothing;
  const gst = round2((num(amount) * num(gstRate)) / 100);
  const isOtherState =
    Boolean(sez) ||
    (Boolean(partyStateCode) && Boolean(ownStateCode) && String(partyStateCode) !== String(ownStateCode));
  if (isOtherState) return { ...nothing, igstAmount: gst };
  const half = round2(gst / 2);
  return { sgstAmount: round2(gst - half), cgstAmount: half, igstAmount: 0 };
}
