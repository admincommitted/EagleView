// CSR Posting: the fortnightly Cargo Sales Report of an airline (or of the IATA agent whose stock was used) posted to
// the books. Nothing here touches the database: the fortnight, the parties with their AWBs, the sum "Due to Airline"
// the screen works out, the checks before posting and the lines of the voucher.

export const PARTY_TYPES = ['Airline', 'IATA Agent'];
export const CSR_SCREEN = 'csr';
// the two blocks of GST: on the airline's bill, and on the due-agent charges
export const GST_BLOCKS = [
  { tick: 'isGst', prefix: '', label: 'GST' },
  { tick: 'isGstOnDueAgent', prefix: 'da', label: 'GST On Due Agent' },
];
const GST_HEADS = ['Igst', 'Sgst', 'Cgst'];
const RUPEES = 'INR';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const num = (value) => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100 || 0;
const idOf = (value) => Number.parseInt(value, 10) || 0;
const isOn = (value) => value === true || value === 1 || value === '1';
const text = (value, length) =>
  String(value ?? '')
    .trim()
    .slice(0, length);
const pad = (value) => String(value).padStart(2, '0');
const lower = (word) => word.charAt(0).toLowerCase() + word.slice(1);
/** The key of a GST box: igstAmount / daIgstAmount, igstLedgerId / daIgstLedgerId. */
export const gstKey = (block, head, part) => (block.prefix ? block.prefix + head : lower(head)) + part;

/**
 * A CASS fortnight 'YYYY-MM-1' (1st to 15th) or 'YYYY-MM-2' (16th to the end of the month): its days, its name, and
 * the day a CSR of it is posted on - the last day of the month, whichever fortnight it is. null when it is no fortnight.
 */
export function fortnightOf(period) {
  const match = /^(\d{4})-(\d{2})-([12])$/.exec(String(period ?? ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const isFirst = match[3] === '1';
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = (number) => match[1] + '-' + match[2] + '-' + pad(number);
  return {
    period: match[0],
    from: day(isFirst ? 1 : 16),
    to: day(isFirst ? 15 : lastDay),
    label: (isFirst ? '1st' : '2nd') + ' Fortnight ' + MONTH_NAMES[month - 1] + '-' + year,
    postingDate: day(lastDay),
  };
}

const isDay = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/**
 * An AWB of the freight side's Cargo Sales Report in the columns of iCAFFE's grid: the commissionable amount (weight
 * charge and valuation), due agent and due carrier (with the tax), each prepaid and collect, and their total.
 * `prepaid` is what goes into Total Prepaid: commissionable and due carrier prepaid - and, when the CSR is that of
 * an IATA agent whose stock was used, the due-agent charges prepaid too, as that agent collected them.
 * `dueAgentCc` are the agent's own charges collected at the other end; `commission` is what the report worked out
 * on the weight charge (shown for reference).
 */
export function csrAwbOf(item, partyType) {
  const commPp = round2(num(item.weightPP) + num(item.valuationPP));
  const dcPp = round2(num(item.dueCarrierPP) + num(item.taxPP));
  const commCc = round2(num(item.weightCC) + num(item.valuationCC));
  const dcCc = round2(num(item.dueCarrierCC) + num(item.taxCC));
  const daPp = round2(num(item.dueAgentPP));
  const daCc = round2(num(item.dueAgentCC));
  return {
    id: item.id,
    awbNumber: item.awbNumber || '',
    date: item.date || '',
    destination: item.destination || '',
    airline: item.airline || '',
    agent: item.agent || '',
    chargeableWeight: num(item.chargeableWeight),
    commPp,
    daPp,
    dcPp,
    commCc,
    daCc,
    dcCc,
    total: round2(commPp + daPp + dcPp + commCc + daCc + dcCc),
    prepaid: round2(commPp + dcPp + (partyType === PARTY_TYPES[1] ? daPp : 0)),
    dueAgentCc: daCc,
    commission: round2(num(item.commissionPP) + num(item.commissionCC)),
  };
}

const sumOf = (rows, key) => round2(rows.reduce((total, row) => total + num(row[key]), 0));

/**
 * The parties of a fortnight with their AWBs: one per airline (by AWB prefix), or one per IATA agent on the AWBs.
 * Only AWBs in rupees are taken - the posting is in rupees; `otherCurrency` says how many were left out.
 */
export function partiesOf(items, partyType) {
  const byAgent = partyType === PARTY_TYPES[1];
  const parties = new Map();
  let otherCurrency = 0;
  for (const item of items) {
    if (String(item.currency || RUPEES).toUpperCase() !== RUPEES) {
      otherCurrency += 1;
      continue;
    }
    const partyKey = String(byAgent ? item.agentKey : item.airlinePrefix) || '-';
    if (!parties.has(partyKey)) {
      const partyName = byAgent ? item.agentName || item.agent || partyKey : item.airline || partyKey;
      parties.set(partyKey, { partyKey, partyName: String(partyName).trim(), awbs: [] });
    }
    parties.get(partyKey).awbs.push(csrAwbOf(item, partyType));
  }
  const list = [...parties.values()].map((party) => ({
    ...party,
    totalPrepaid: sumOf(party.awbs, 'prepaid'),
    dueAgentCc: sumOf(party.awbs, 'dueAgentCc'),
    commission: sumOf(party.awbs, 'commission'),
  }));
  return { parties: list.sort((one, other) => one.partyName.localeCompare(other.partyName)), otherCurrency };
}

/** The boxes of the screen as they are kept and posted. */
export function cleanCsrHeader(header) {
  const source = header || {};
  const clean = {
    partyType: PARTY_TYPES.includes(source.partyType) ? source.partyType : '',
    period: fortnightOf(source.period) ? source.period : '',
    partyKey: text(source.partyKey, 60),
    partyName: text(source.partyName, 200),
    partyLedgerId: idOf(source.partyLedgerId),
    branchCode: text(source.branchCode, 20).toUpperCase(),
    division: text(source.division, 2).toUpperCase(),
    address: text(source.address, 250),
    partyGstin: text(source.partyGstin, 15).toUpperCase(),
    stateName: text(source.stateName, 50),
    stateCode: text(source.stateCode, 2),
    partyInvoiceNo: text(source.partyInvoiceNo, 50),
    awbIds: [...new Set((Array.isArray(source.awbIds) ? source.awbIds : []).map(idOf).filter(Boolean))],
    prepaidLedgerId: idOf(source.prepaidLedgerId),
    dueAgentCc: round2(num(source.dueAgentCc)),
    dueAgentLedgerId: idOf(source.dueAgentLedgerId),
    freightDifference: round2(num(source.freightDifference)),
    freightDifferenceLedgerId: idOf(source.freightDifferenceLedgerId),
    isTdsOnComm: isOn(source.isTdsOnComm),
    tdsCommOn: round2(num(source.tdsCommOn)),
    tdsCommRate: num(source.tdsCommRate),
    tdsCommLedgerId: idOf(source.tdsCommLedgerId),
    isTdsOnContract: isOn(source.isTdsOnContract),
    tdsContractOn: round2(num(source.tdsContractOn)),
    tdsContractRate: num(source.tdsContractRate),
    tdsContractLedgerId: idOf(source.tdsContractLedgerId),
    tdsParty: text(source.tdsParty, 100),
    postingDate: text(source.postingDate, 10),
  };
  for (const block of GST_BLOCKS) {
    // GST on the due-agent charges is for the CSR of an IATA agent only: with an airline its tick is locked
    const isOpen = block.prefix ? clean.partyType === PARTY_TYPES[1] : true;
    clean[block.tick] = isOpen && isOn(source[block.tick]);
    for (const head of GST_HEADS) {
      clean[gstKey(block, head, 'Amount')] = isOpen ? round2(num(source[gstKey(block, head, 'Amount')])) : 0;
      clean[gstKey(block, head, 'LedgerId')] = idOf(source[gstKey(block, head, 'LedgerId')]);
    }
  }
  return clean;
}

// The GST on the freight counts whether its tick is on or not - the tick only opens its boxes for typing, as on
// iCAFFE; the GST on the due-agent charges counts when its tick is on.
const countsGst = (header, block) => !block.prefix || header[block.tick];
const gstOf = (header, block) =>
  countsGst(header, block)
    ? round2(GST_HEADS.reduce((total, head) => total + header[gstKey(block, head, 'Amount')], 0))
    : 0;

/**
 * The sums of the screen. Both TDS amounts are rounded to the rupee, as on iCAFFE.
 * Due to Airline = Total Prepaid - Due Agent (CC) - Freight Difference + TDS On Comm. - TDS On Contract + GST
 * + GST On Due Agent.
 */
export function csrTotalsOf(header, totalPrepaid) {
  const tdsComm = header.isTdsOnComm ? Math.round((header.tdsCommOn * header.tdsCommRate) / 100) : 0;
  const tdsContract = header.isTdsOnContract ? Math.round((header.tdsContractOn * header.tdsContractRate) / 100) : 0;
  const gst = gstOf(header, GST_BLOCKS[0]);
  const gstOnDueAgent = gstOf(header, GST_BLOCKS[1]);
  const prepaid = round2(num(totalPrepaid));
  return {
    totalPrepaid: prepaid,
    tdsComm,
    tdsContract,
    gst,
    gstOnDueAgent,
    dueToAirline: round2(
      prepaid - header.dueAgentCc - header.freightDifference + tdsComm - tdsContract + gst + gstOnDueAgent,
    ),
  };
}

function gstProblem(header, block) {
  if (!countsGst(header, block)) return null;
  const amountOf = (head) => header[gstKey(block, head, 'Amount')];
  if (GST_HEADS.some((head) => amountOf(head) < 0)) return block.label + ' cannot be negative';
  // a tick with nothing typed: only the due-agent block asks for its amount (the freight GST may well be nil)
  if (!GST_HEADS.some((head) => amountOf(head) > 0)) return block.prefix ? 'Enter the amount of ' + block.label : null;
  if (amountOf('Igst') > 0 && (amountOf('Sgst') > 0 || amountOf('Cgst') > 0)) {
    return block.label + ': enter IGST, or SGST and CGST - not both';
  }
  const missing = GST_HEADS.find((head) => amountOf(head) > 0 && !header[gstKey(block, head, 'LedgerId')]);
  return missing ? 'Select the ' + missing.toUpperCase() + ' account of ' + block.label : null;
}

function tdsProblem(isTicked, onAmount, rate, ledgerId, label) {
  if (!isTicked) return null;
  if (!(onAmount > 0)) return 'Enter the amount ' + label + ' is worked out on';
  if (!(rate > 0) || rate > 100) return 'Enter the rate % of ' + label;
  return ledgerId ? null : 'Select the account of ' + label;
}

export const NO_AWB = 'Please select at least one AWB for CSR posting from grid.';

/**
 * Why the CSR cannot be posted - the checks of the iCAFFE page in its order and words, with the accounts this screen
 * needs between them; null when it can. `awbs` are the AWBs picked, as the books have them.
 */
export function csrProblem(header, awbs) {
  if (!header.partyType) return 'Please Select Party Type.';
  if (!header.period) return 'Please select Month.';
  if (!header.partyKey) return 'Please select a party for CSR posting from grid.';
  const totals = csrTotalsOf(header, sumOf(awbs, 'prepaid'));
  if (!awbs.length || !totals.dueToAirline) return NO_AWB;
  if (!header.branchCode) return 'Select Branch';
  if (!header.partyLedgerId) return 'Select Party Account';
  if (totals.totalPrepaid > 0 && !header.prepaidLedgerId) return 'Select the account of Total Prepaid';
  if (header.dueAgentCc < 0 || header.freightDifference < 0) return 'An amount cannot be negative';
  if (header.dueAgentCc > 0 && !header.dueAgentLedgerId) return 'Select the account of Due Agent (CC)';
  if (header.freightDifference > 0 && !header.freightDifferenceLedgerId) {
    return 'Select the account of Freight Difference';
  }
  const problem =
    tdsProblem(header.isTdsOnComm, header.tdsCommOn, header.tdsCommRate, header.tdsCommLedgerId, 'TDS On Comm.') ||
    tdsProblem(
      header.isTdsOnContract,
      header.tdsContractOn,
      header.tdsContractRate,
      header.tdsContractLedgerId,
      'TDS On Contract',
    ) ||
    gstProblem(header, GST_BLOCKS[0]) ||
    gstProblem(header, GST_BLOCKS[1]);
  if (problem) return problem;
  if (!header.postingDate) return "CSR Date can't be left blank";
  if (!isDay(header.postingDate)) return 'Please enter valid Posting Date in "dd/MM/yyyy" format.';
  return null;
}

/**
 * The voucher of a CSR - a journal. What adds to "Due to Airline" on the screen is debited to its account (the
 * prepaid freight, the TDS the airline kept back on the commission, the GST), what is taken off is credited (the
 * agent's due-agent charges, the freight difference, the TDS deducted on the contract), and the party stands for
 * what is due to it.
 */
export function csrPostingOf(header, awbs) {
  const totals = csrTotalsOf(header, sumOf(awbs, 'prepaid'));
  const fortnight = fortnightOf(header.period);
  const details = [];
  const line = (ledgerId, dc, amount, remarks) => {
    if (amount > 0) details.push({ ledgerId, dc, amount: round2(amount), remarks });
  };
  line(header.prepaidLedgerId, 'Dr', totals.totalPrepaid, 'Total Prepaid');
  line(header.dueAgentLedgerId, 'Cr', header.dueAgentCc, 'Due Agent (CC)');
  line(header.freightDifferenceLedgerId, 'Cr', header.freightDifference, 'Freight Difference');
  line(header.tdsCommLedgerId, 'Dr', totals.tdsComm, 'TDS On Comm.');
  line(header.tdsContractLedgerId, 'Cr', totals.tdsContract, 'TDS On Contract');
  for (const block of GST_BLOCKS) {
    if (!countsGst(header, block)) continue;
    for (const head of GST_HEADS) {
      const amount = header[gstKey(block, head, 'Amount')];
      line(header[gstKey(block, head, 'LedgerId')], 'Dr', amount, block.label + ' ' + head.toUpperCase());
    }
  }
  line(header.partyLedgerId, totals.dueToAirline > 0 ? 'Cr' : 'Dr', Math.abs(totals.dueToAirline), 'Due to Airline');
  const invoice = header.partyInvoiceNo ? ', Inv ' + header.partyInvoiceNo : '';
  return {
    details,
    totals,
    refNo: header.partyInvoiceNo,
    narration: ('CSR ' + header.partyName + ' ' + fortnight.label + invoice + ' - ' + awbs.length + ' AWB').slice(
      0,
      250,
    ),
  };
}
