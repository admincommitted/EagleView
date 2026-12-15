// Inter Branch Transfer, Raise and Accept, as iCAFFE has the pages: a bank or cash transfer moves money, a journal
// transfer moves balances with lines of accounts. Nothing here touches the database: the boxes of each page as they
// are used, what stops a save, the lines of the two vouchers and the rows of the grids.

/**
 * Raise - Bank / Raise - Cash and Accept - Bank / Accept - Cash differ only in the kind of account they move; a
 * journal transfer has lines of accounts in place of the one account and its amount.
 */
export const KINDS = {
  bank: { title: 'Bank', hasDocument: true, hasLines: false },
  cash: { title: 'Cash', hasDocument: false, hasLines: false },
  journal: { title: 'Journal', hasDocument: false, hasLines: true },
};
export const NO_LINES = 'Enter Data in Grid';
export const DOC_TYPES = ['DD', 'CQ'];
export const WAITING = 'Waiting';
export const ACCEPTED = 'Accepted';
export const MAX_NARRATION = { raise: 300, accept: 100 };
export const MAX_VERIFIED_BY = 15;
export const MAX_DOCUMENT_NO = 15;

const text = (value) => String(value ?? '').trim();
const upper = (value) => text(value).toUpperCase();
const idOf = (value) => Number.parseInt(value, 10) || 0;
const pad = (value) => String(value).padStart(2, '0');
const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100 || 0;
const amountOf = (value) => {
  const parsed = Number.parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? round2(parsed) : 0;
};

/** 24-11-2026, 24/11/2026 and 2026-11-24 all come as a date; the answer is 2026-11-24, or '' when it is no date. */
export function isoDateOf(value) {
  const typed = text(value);
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(typed);
  let parts = match ? [match[1], match[2], match[3]] : null;
  if (!parts) {
    match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(typed);
    parts = match ? [match[3], pad(match[2]), pad(match[1])] : null;
  }
  if (!parts) return '';
  const day = parts.join('-');
  const date = new Date(day + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : '';
}

// ---- the lines of a journal transfer

/** Lines as they are used: an account, Dr or Cr, an amount above nil and the docket typed beside it. */
export const cleanLines = (lines) =>
  (Array.isArray(lines) ? lines : [])
    .map((line) => ({
      ledgerId: idOf(line && line.ledgerId),
      dc: line && line.dc === 'Cr' ? 'Cr' : 'Dr',
      amount: amountOf(line && line.amount),
      docketNo: text(line && line.docketNo),
    }))
    .filter((line) => line.ledgerId && line.amount > 0);

/** What the lines come to: above nil when the debits are more. */
export const netDebit = (lines) =>
  round2(lines.reduce((sum, line) => sum + (line.dc === 'Dr' ? line.amount : -line.amount), 0));

/** The lines the other branch is offered for its side: the same accounts on the other side. */
export const mirrorLines = (lines) => lines.map((line) => ({ ...line, dc: line.dc === 'Dr' ? 'Cr' : 'Dr' }));

/** Lines kept as text beside a transfer; [] when they cannot be read. */
export function linesOfJson(json) {
  try {
    return cleanLines(JSON.parse(json || '[]'));
  } catch {
    return [];
  }
}

// the lines of a voucher, and the branch's control account for what they come to
const withBranchLine = (lines, branchLedgerId, remarks) => {
  const net = netDebit(lines);
  return [
    ...lines.map((line) => ({
      ledgerId: line.ledgerId,
      dc: line.dc,
      amount: line.amount,
      remarks: line.docketNo ? 'Docket ' + line.docketNo : 'Inter branch journal',
    })),
    { ledgerId: branchLedgerId, dc: net > 0 ? 'Cr' : 'Dr', amount: Math.abs(net), remarks },
  ];
};

/** The boxes kept as one text beside a transfer (they have no column of their own); {} when it cannot be read. */
export function boxesOf(json) {
  try {
    const boxes = JSON.parse(json || '{}');
    return boxes && typeof boxes === 'object' ? boxes : {};
  } catch {
    return {};
  }
}

// ---- Raise

/** The boxes of Raise as they are used. A cash transfer has no DD / CQ, Document No or Document Dt. */
export function cleanRaise(body, kind) {
  const source = body || {};
  const hasDocument = KINDS[kind].hasDocument;
  // a journal transfer is as much as its lines come to; its first line stands for it in the lists
  const lines = KINDS[kind].hasLines ? cleanLines(source.lines) : [];
  return {
    lines,
    branchCode: upper(source.branchCode),
    division: upper(source.division),
    toBranch: upper(source.toBranch),
    date: isoDateOf(source.date),
    fromLedgerId: KINDS[kind].hasLines ? (lines[0] || {}).ledgerId || 0 : idOf(source.fromLedgerId),
    amount: KINDS[kind].hasLines ? Math.abs(netDebit(lines)) : amountOf(source.amount),
    docType: hasDocument && DOC_TYPES.includes(source.docType) ? source.docType : hasDocument ? DOC_TYPES[0] : '',
    docNo: hasDocument ? text(source.docNo) : '',
    docDate: hasDocument ? isoDateOf(source.docDate) : '',
    docDateTyped: hasDocument ? text(source.docDate) : '',
    docketNo: text(source.docketNo),
    narration: text(source.narration),
    verifiedBy: text(source.verifiedBy),
    verifiedOn: isoDateOf(source.verifiedOn),
  };
}

// Raise - Journal: the grid of lines first, as on iCAFFE
function journalRaiseProblem(raise) {
  if (!raise.lines.length) return NO_LINES;
  if (!raise.date) return 'Please enter valid Voucher Date';
  if (!raise.branchCode) return 'Please select the Current Branch / Division';
  if (!raise.toBranch) return 'Please select an Division.';
  if (raise.toBranch === raise.branchCode) return 'Cannot allow transfer to current Division itself.';
  if (!raise.narration) return 'Please enter Narration.';
  if (raise.narration.length > MAX_NARRATION.raise)
    return 'Narration can be at most ' + MAX_NARRATION.raise + ' characters';
  if (raise.verifiedBy.length > MAX_VERIFIED_BY) return 'Verified By can be at most ' + MAX_VERIFIED_BY + ' characters';
  return raise.amount ? null : 'The lines come to nil - nothing is left to transfer to the other branch';
}

/** What stops a Raise from being saved - iCAFFE's checks in its order, with its words where it has them. */
export function raiseProblem(raise, kind) {
  if (KINDS[kind].hasLines) return journalRaiseProblem(raise);
  if (!raise.date) return 'Please enter valid Voucher Date';
  if (!raise.branchCode) return 'Please select the Current Branch / Division';
  if (!raise.toBranch) return 'Please select an Transfer To Branch / Division';
  if (raise.toBranch === raise.branchCode) return 'Cannot allow transfer to current Division itself.';
  if (!raise.fromLedgerId) return 'Please select an Account Name.';
  if (raise.amount <= 0) return 'Please enter Amount.';
  if (!raise.narration) return 'Please enter Narration.';
  if (raise.narration.length > MAX_NARRATION.raise)
    return 'Narration can be at most ' + MAX_NARRATION.raise + ' characters';
  if (raise.verifiedBy.length > MAX_VERIFIED_BY) return 'Verified By can be at most ' + MAX_VERIFIED_BY + ' characters';
  if (!KINDS[kind].hasDocument) return null;
  if (raise.docNo && !new RegExp('^\\d{1,' + MAX_DOCUMENT_NO + '}$').test(raise.docNo)) {
    return 'Document No takes digits only, up to ' + MAX_DOCUMENT_NO;
  }
  return raise.docDateTyped && !raise.docDate ? 'Please enter valid Cheque/DD Date' : null;
}

/** The boxes of a Raise that have no column of their own. */
export const raiseBoxesOf = (raise, stamps) => ({
  division: raise.division,
  docType: raise.docType,
  docDate: raise.docDate,
  docketNo: raise.docketNo,
  verifiedBy: raise.verifiedBy,
  verifiedOn: raise.verifiedOn,
  ...(raise.lines.length ? { lines: raise.lines } : {}),
  ...stamps,
});

/**
 * The raising voucher. Bank / cash: the money leaves our bank or cash, and the other branch owes it to us till it
 * accepts. Journal: the lines as typed, and the other branch's control account for what they come to.
 */
export const raiseLinesOf = (raise, kind, toBranchLedgerId) =>
  KINDS[kind].hasLines
    ? withBranchLine(raise.lines, toBranchLedgerId, 'Inter branch to ' + raise.toBranch)
    : [
        { ledgerId: toBranchLedgerId, dc: 'Dr', amount: raise.amount, remarks: 'Inter branch to ' + raise.toBranch },
        { ledgerId: raise.fromLedgerId, dc: 'Cr', amount: raise.amount, remarks: KINDS[kind].title + ' Transfer' },
      ];

// ---- Accept

/** The boxes of Accept the receiving branch fills; the rest comes from the transfer as it was raised. */
export function cleanAccept(body) {
  const source = body || {};
  return {
    branchCode: upper(source.branchCode),
    division: upper(source.division),
    date: isoDateOf(source.date),
    toLedgerId: idOf(source.toLedgerId),
    lines: cleanLines(source.lines),
    docketNo: text(source.docketNo),
    narration: text(source.narration),
    verifiedBy: text(source.verifiedBy),
    verifiedOn: isoDateOf(source.verifiedOn),
  };
}

/** What stops an Accept from being saved. `transfer` is the raised transfer it accepts. */
export function acceptProblem(accept, transfer) {
  if (!accept.date) return 'Please enter valid Voucher Date';
  if (!transfer) return 'Please select an Transfer To Branch / Division';
  if (!accept.branchCode) return 'Please select the Current Branch / Division';
  if (accept.branchCode !== upper(transfer.toBranch)) {
    return 'This transfer was raised to branch ' + upper(transfer.toBranch) + ' - accept it under that branch';
  }
  const isJournal = KINDS[transfer.type].hasLines;
  if (isJournal && !accept.lines.length) return NO_LINES;
  if (!isJournal && !accept.toLedgerId) return 'Please select an Account Name.';
  if (!accept.narration) return 'Please enter Narration.';
  const maxNarration = isJournal ? MAX_NARRATION.raise : MAX_NARRATION.accept;
  if (accept.narration.length > maxNarration) return 'Narration can be at most ' + maxNarration + ' characters';
  // the two branches' control accounts must agree: this side comes to what the other side was raised for
  const asked = netDebit(linesOfJson(transfer.toLines));
  if (isJournal && asked && Math.abs(netDebit(accept.lines) - asked) > 0.005) {
    return (
      'The lines must come to ' +
      Math.abs(asked).toFixed(2) +
      (asked > 0 ? ' Dr' : ' Cr') +
      ' in all, as the other branch raised'
    );
  }
  if (accept.verifiedBy.length > MAX_VERIFIED_BY)
    return 'Verified By can be at most ' + MAX_VERIFIED_BY + ' characters';
  return accept.date < String(transfer.date).slice(0, 10)
    ? 'Date cannot be before the date the transfer was raised'
    : null;
}

export const acceptBoxesOf = (accept, stamps) => ({
  division: accept.division,
  date: accept.date,
  narration: accept.narration,
  docketNo: accept.docketNo,
  verifiedBy: accept.verifiedBy,
  verifiedOn: accept.verifiedOn,
  ...stamps,
});

/**
 * The accepting voucher. Bank / cash: the money comes into our bank or cash, and what we owed the raising branch is
 * settled. Journal: the lines as typed, and the raising branch's control account for what they come to.
 */
export const acceptLinesOf = (transfer, accept, fromBranchLedgerId) =>
  KINDS[transfer.type].hasLines
    ? withBranchLine(accept.lines, fromBranchLedgerId, 'Inter branch from ' + upper(transfer.fromBranch))
    : [
        {
          ledgerId: accept.toLedgerId,
          dc: 'Dr',
          amount: round2(transfer.amount),
          remarks: KINDS[transfer.type].title + ' Transfer',
        },
        {
          ledgerId: fromBranchLedgerId,
          dc: 'Cr',
          amount: round2(transfer.amount),
          remarks: 'Inter branch from ' + upper(transfer.fromBranch),
        },
      ];

// ---- the grids

const dayOf = (value) => String(value || '').slice(0, 10);

/**
 * A transfer as the two pages show it: its Raise side (a row of the Raise search and of the pending grid) and, once
 * accepted, its Accept side. `names` = { ledgers: Map(id -> name), vouchers: Map(id -> number) }.
 */
export function transferViewOf(transfer, names) {
  const raiseBoxes = boxesOf(transfer.raiseBoxes);
  const acceptBoxes = boxesOf(transfer.acceptBoxes);
  const amount = round2(transfer.amount);
  const raise = {
    voucherId: transfer.raiseVoucherId,
    voucherNumber: names.vouchers.get(Number(transfer.raiseVoucherId)) || '',
    date: dayOf(transfer.date),
    branchCode: upper(transfer.fromBranch),
    division: raiseBoxes.division || '',
    toBranch: upper(transfer.toBranch),
    fromLedgerId: Number(transfer.fromLedgerId) || 0,
    accountName: names.ledgers.get(Number(transfer.fromLedgerId)) || '',
    amount,
    debit: 0,
    credit: amount,
    docType: raiseBoxes.docType || '',
    docNo: transfer.refNo || '',
    docDate: raiseBoxes.docDate || '',
    docketNo: raiseBoxes.docketNo || '',
    narration: transfer.narration || '',
    verifiedBy: raiseBoxes.verifiedBy || '',
    verifiedOn: raiseBoxes.verifiedOn || '',
    enteredBy: transfer.raisedBy || '',
    enteredOn: dayOf(transfer.createdAt),
    modifiedBy: raiseBoxes.modifiedBy || '',
    modifiedOn: dayOf(raiseBoxes.modifiedOn),
  };
  const accept =
    transfer.status !== ACCEPTED
      ? null
      : {
          voucherId: transfer.acceptVoucherId,
          voucherNumber: names.vouchers.get(Number(transfer.acceptVoucherId)) || '',
          date: acceptBoxes.date || dayOf(transfer.decidedAt),
          branchCode: upper(transfer.toBranch),
          division: acceptBoxes.division || '',
          toLedgerId: Number(transfer.toLedgerId) || 0,
          accountName: names.ledgers.get(Number(transfer.toLedgerId)) || '',
          amount,
          debit: amount,
          credit: 0,
          docketNo: acceptBoxes.docketNo || '',
          narration: acceptBoxes.narration || '',
          verifiedBy: acceptBoxes.verifiedBy || '',
          verifiedOn: acceptBoxes.verifiedOn || '',
          enteredBy: transfer.decidedBy || '',
          enteredOn: dayOf(transfer.decidedAt),
          modifiedBy: acceptBoxes.modifiedBy || '',
          modifiedOn: dayOf(acceptBoxes.modifiedOn),
        };
  const view = {
    id: transfer.id,
    ibNo: transfer.ibNo || '',
    kind: transfer.type,
    status: transfer.status,
    raise,
    accept,
  };
  return KINDS[transfer.type] && KINDS[transfer.type].hasLines
    ? withJournalLines(view, transfer, raiseBoxes, names)
    : view;
}

const sumOf = (lines, dc) => round2(lines.filter((line) => line.dc === dc).reduce((sum, line) => sum + line.amount, 0));
// what a grid shows of a voucher of lines: its first account (and how many more), and its two totals
const lineSummary = (lines) => ({
  accountName: lines.length
    ? lines[0].accountName + (lines.length > 1 ? ' (+' + (lines.length - 1) + ' more)' : '')
    : '',
  debit: sumOf(lines, 'Dr'),
  credit: sumOf(lines, 'Cr'),
});

// a journal transfer: the lines the raising branch booked, and the lines of the other side - offered while it
// waits, as booked once it is accepted. A transfer of the older screen has one account of its own and no lines kept.
function withJournalLines(view, transfer, raiseBoxes, names) {
  const named = (lines) => lines.map((line) => ({ ...line, accountName: names.ledgers.get(line.ledgerId) || '' }));
  const otherSide = linesOfJson(transfer.toLines);
  const ownLines = cleanLines(raiseBoxes.lines);
  const raiseLines = ownLines.length
    ? ownLines
    : cleanLines([
        { ledgerId: transfer.fromLedgerId, dc: netDebit(otherSide) > 0 ? 'Cr' : 'Dr', amount: transfer.amount },
      ]);
  const raise = { ...view.raise, lines: named(raiseLines), ...lineSummary(named(raiseLines)) };
  const accept = view.accept ? { ...view.accept, ...lineSummary(named(otherSide)) } : null;
  return { ...view, raise, accept, otherLines: named(otherSide) };
}
