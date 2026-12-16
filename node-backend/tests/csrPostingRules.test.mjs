// Rules of CSR Posting that need no database: the fortnight, the parties with their AWBs, the sum "Due to Airline",
// the checks before posting and the lines of the voucher.
// Run: node tests/csrPostingRules.test.mjs
import assert from 'node:assert/strict';
import {
  NO_AWB,
  cleanCsrHeader,
  csrAwbOf,
  csrPostingOf,
  csrProblem,
  csrTotalsOf,
  fortnightOf,
  partiesOf,
} from '../src/modules/account/hub/csr-posting/csrPostingRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};

// ---- the fortnight; a CSR is posted on the last day of its month, whichever fortnight it is
same(fortnightOf('2026-11-1'), {
  period: '2026-11-1',
  from: '2026-11-01',
  to: '2026-11-15',
  label: '1st Fortnight Nov-2026',
  postingDate: '2026-11-30',
});
same(fortnightOf('2026-11-2'), {
  period: '2026-11-2',
  from: '2026-11-16',
  to: '2026-11-30',
  label: '2nd Fortnight Nov-2026',
  postingDate: '2026-11-30',
});
same(
  [fortnightOf('2027-02-2').to, fortnightOf('2028-02-1').postingDate, fortnightOf('2026-12-2').to],
  ['2027-02-28', '2028-02-29', '2026-12-31'],
  'February of a leap year ends on the 29th',
);
same(
  [fortnightOf('2026-11-3'), fortnightOf('2026-13-1'), fortnightOf('Nov'), fortnightOf(undefined)],
  [null, null, null, null],
);

// ---- an AWB in the columns of iCAFFE's grid; Total Prepaid takes the due-agent charges only for an IATA agent's CSR
const item = (id, prefix, airline, agentKey, agentName, extra) => ({
  id,
  awbNumber: prefix + '-1234567' + id,
  date: '2026-11-0' + id,
  airlinePrefix: prefix,
  airline,
  agentKey,
  agentName,
  agent: agentName + ' (' + agentKey + ')',
  destination: 'DXB',
  ppcc: 'PP',
  chargeableWeight: 100,
  currency: 'INR',
  weightPP: 10000,
  weightCC: 0,
  valuationPP: 50,
  valuationCC: 0,
  taxPP: 20,
  taxCC: 0,
  dueCarrierPP: 300,
  dueCarrierCC: 0,
  dueAgentPP: 250,
  dueAgentCC: 0,
  commissionPP: 500,
  commissionCC: 0,
  ...extra,
});
const first = item(1, '176', 'EMIRATES', '1434567', 'COMMITTED CARGO');
same(csrAwbOf(first, 'Airline'), {
  id: 1,
  awbNumber: '176-12345671',
  date: '2026-11-01',
  destination: 'DXB',
  airline: 'EMIRATES',
  agent: 'COMMITTED CARGO (1434567)',
  chargeableWeight: 100,
  commPp: 10050,
  daPp: 250,
  dcPp: 320,
  commCc: 0,
  daCc: 0,
  dcCc: 0,
  total: 10620,
  prepaid: 10370,
  dueAgentCc: 0,
  commission: 500,
});
same(csrAwbOf(first, 'IATA Agent').prepaid, 10620, 'an IATA agent collected the due-agent charges too');
const collect = {
  ppcc: 'CC',
  weightPP: 0,
  weightCC: 8000,
  valuationPP: 0,
  valuationCC: 40,
  taxPP: 0,
  taxCC: 10,
  dueCarrierPP: 0,
  dueCarrierCC: 150,
  dueAgentPP: 0,
  dueAgentCC: 400,
  commissionPP: 0,
  commissionCC: 400,
};
same(
  ((awb) => [awb.commPp, awb.daPp, awb.dcPp, awb.commCc, awb.daCc, awb.dcCc, awb.total, awb.prepaid, awb.dueAgentCc])(
    csrAwbOf(item(2, '176', 'EMIRATES', '1', 'X', collect), 'IATA Agent'),
  ),
  [0, 0, 0, 8040, 400, 160, 8600, 0, 400],
);

// ---- the parties: one per airline, or one per IATA agent; AWBs not in rupees are left out
const items = [
  first,
  item(2, '176', 'EMIRATES', '1499999', 'OTHER AGENT', collect),
  item(3, '098', 'AIR INDIA', '1434567', 'COMMITTED CARGO', { weightPP: 5000.5 }),
  item(4, '098', 'AIR INDIA', '1434567', 'COMMITTED CARGO', { currency: 'usd' }),
];
const byAirline = partiesOf(items, 'Airline');
same(
  [
    byAirline.otherCurrency,
    byAirline.parties.map((party) => [
      party.partyKey,
      party.partyName,
      party.awbs.map((awb) => awb.id),
      party.totalPrepaid,
      party.dueAgentCc,
      party.commission,
    ]),
  ],
  [
    1,
    [
      ['098', 'AIR INDIA', [3], 5370.5, 0, 500],
      ['176', 'EMIRATES', [1, 2], 10370, 400, 900],
    ],
  ],
);
same(
  partiesOf(items, 'IATA Agent').parties.map((party) => [
    party.partyKey,
    party.partyName,
    party.awbs.map((awb) => awb.id),
    party.totalPrepaid,
  ]),
  [
    ['1434567', 'COMMITTED CARGO', [1, 3], 16240.5],
    ['1499999', 'OTHER AGENT', [2], 0],
  ],
);
same(partiesOf([], 'Airline'), { parties: [], otherCurrency: 0 });

// ---- the boxes as they are kept
const typed = {
  partyType: 'Airline',
  period: '2026-11-1',
  partyKey: '176',
  partyName: ' EMIRATES ',
  partyLedgerId: '104',
  branchCode: 'del',
  division: 'ae',
  address: 'T3, IGI Airport',
  partyGstin: '07aaace1234e1z5',
  stateName: 'Delhi',
  stateCode: '07',
  partyInvoiceNo: ' EK/CSR/221 ',
  awbIds: ['1', 2, 2, 'x'],
  prepaidLedgerId: 12,
  dueAgentCc: '400',
  dueAgentLedgerId: 11,
  freightDifference: '900.004',
  freightDifferenceLedgerId: 13,
  isTdsOnComm: 1,
  tdsCommOn: 900,
  tdsCommRate: '5',
  tdsCommLedgerId: 105,
  isTdsOnContract: '1',
  tdsContractOn: 10370,
  tdsContractRate: 2,
  tdsContractLedgerId: 106,
  isGst: true,
  igstAmount: '0',
  sgstAmount: 466.65,
  sgstLedgerId: 108,
  cgstAmount: 466.65,
  cgstLedgerId: 109,
  isGstOnDueAgent: 1,
  daIgstAmount: 72,
  daIgstLedgerId: 110,
  tdsParty: 'EMIRATES',
  postingDate: '2026-11-30',
  junk: 1,
};
const header = cleanCsrHeader(typed);
same(
  [
    header.partyName,
    header.partyLedgerId,
    header.branchCode,
    header.division,
    header.partyGstin,
    header.partyInvoiceNo,
    header.awbIds,
    header.freightDifference,
    header.isTdsOnComm,
    header.isTdsOnContract,
    header.isGst,
    header.sgstAmount,
    'junk' in header,
  ],
  ['EMIRATES', 104, 'DEL', 'AE', '07AAACE1234E1Z5', 'EK/CSR/221', [1, 2], 900, true, true, true, 466.65, false],
);
same(
  [header.isGstOnDueAgent, header.daIgstAmount, header.daIgstLedgerId],
  [false, 0, 110],
  'GST on the due-agent charges is for the CSR of an IATA agent only',
);
const agentHeader = cleanCsrHeader({ ...typed, partyType: 'IATA Agent' });
same([agentHeader.isGstOnDueAgent, agentHeader.daIgstAmount], [true, 72]);
same(
  [
    cleanCsrHeader({ partyType: 'Shipper', period: '2026-11' }).partyType,
    cleanCsrHeader({ period: '2026-11' }).period,
    cleanCsrHeader(undefined).awbIds,
  ],
  ['', '', []],
);

// ---- Due to Airline = Total Prepaid - Due Agent (CC) - Freight Difference + TDS On Comm. - TDS On Contract + GST + GST On Due Agent
same(
  csrTotalsOf(header, 10370),
  { totalPrepaid: 10370, tdsComm: 45, tdsContract: 207, gst: 933.3, gstOnDueAgent: 0, dueToAirline: 9841.3 },
  'both TDS amounts are rounded to the rupee (207.40 -> 207)',
);
same(csrTotalsOf(agentHeader, 10370).dueToAirline, 9913.3);
same(
  csrTotalsOf(cleanCsrHeader({ ...typed, partyType: 'IATA Agent', isGstOnDueAgent: 0 }), 10370).gstOnDueAgent,
  0,
  'the GST on the due-agent charges counts only when it is ticked',
);
same(
  csrTotalsOf(cleanCsrHeader({ ...typed, isGst: 0 }), 10370).gst,
  933.3,
  'the GST on the freight counts with or without its tick - the tick only opens the boxes',
);
same(csrTotalsOf({ ...header, tdsCommOn: 910 }, 10370).tdsComm, 46, 'TDS On Comm. to the rupee (45.50 -> 46)');
same(csrTotalsOf(cleanCsrHeader({}), 0).dueToAirline, 0);

// ---- the checks of the iCAFFE page in its order and words, with the accounts between them
const awbs = byAirline.parties[1].awbs;
const problem = (changes, list = awbs) => csrProblem(cleanCsrHeader({ ...typed, ...changes }), list);
same(problem({}), null);
same(problem({ partyType: '' }), 'Please Select Party Type.');
same(problem({ period: '2026-11' }), 'Please select Month.');
same(problem({ partyKey: '' }), 'Please select a party for CSR posting from grid.');
same(problem({}, []), NO_AWB);
same(NO_AWB, 'Please select at least one AWB for CSR posting from grid.');
same(
  csrProblem(
    cleanCsrHeader({
      ...typed,
      isTdsOnComm: 0,
      isTdsOnContract: 0,
      sgstAmount: 0,
      cgstAmount: 0,
      dueAgentCc: 0,
      freightDifference: 0,
    }),
    [{ ...awbs[0], prepaid: 0 }],
  ),
  NO_AWB,
  'as on iCAFFE: Due to Airline of 0 counts as no AWB picked',
);
same(problem({ branchCode: '' }), 'Select Branch');
same(problem({ partyLedgerId: '' }), 'Select Party Account');
same(problem({ prepaidLedgerId: '' }), 'Select the account of Total Prepaid');
same(problem({ dueAgentCc: -1 }), 'An amount cannot be negative');
same(problem({ dueAgentLedgerId: 0 }), 'Select the account of Due Agent (CC)');
same(problem({ dueAgentLedgerId: 0, dueAgentCc: 0 }), null, 'an amount of 0 needs no account');
same(problem({ freightDifferenceLedgerId: '' }), 'Select the account of Freight Difference');
same(problem({ tdsCommOn: 0 }), 'Enter the amount TDS On Comm. is worked out on');
same(problem({ tdsCommRate: 0 }), 'Enter the rate % of TDS On Comm.');
same(problem({ tdsCommLedgerId: '' }), 'Select the account of TDS On Comm.');
same(problem({ isTdsOnComm: 0, tdsCommOn: 0, tdsCommRate: 0, tdsCommLedgerId: '' }), null);
same(problem({ tdsContractRate: 101 }), 'Enter the rate % of TDS On Contract');
same(problem({ tdsContractLedgerId: '' }), 'Select the account of TDS On Contract');
same(problem({ sgstAmount: 0, cgstAmount: 0 }), null, 'the freight GST may be nil, ticked or not');
same(problem({ igstAmount: 100 }), 'GST: enter IGST, or SGST and CGST - not both');
same(problem({ cgstLedgerId: '' }), 'Select the CGST account of GST');
same(
  problem({ isGst: 0, cgstLedgerId: '' }),
  'Select the CGST account of GST',
  'an amount standing in a locked box still needs its account',
);
same(problem({ daIgstLedgerId: '' }), null, 'with an airline the due-agent GST is not asked');
same(problem({ partyType: 'IATA Agent', daIgstLedgerId: '' }), 'Select the IGST account of GST On Due Agent');
same(problem({ partyType: 'IATA Agent', daIgstAmount: -5 }), 'GST On Due Agent cannot be negative');
same(problem({ partyType: 'IATA Agent', daIgstAmount: 0 }), 'Enter the amount of GST On Due Agent');
same(problem({ postingDate: '' }), "CSR Date can't be left blank");
same(problem({ postingDate: '2026-11-31' }), 'Please enter valid Posting Date in "dd/MM/yyyy" format.');
same(problem({ postingDate: '30/11/2026' }), 'Please enter valid Posting Date in "dd/MM/yyyy" format.');

// ---- the voucher: what adds to Due to Airline is debited, what is taken off is credited, the party for the rest
const posted = csrPostingOf(header, awbs);
same(posted.details, [
  { ledgerId: 12, dc: 'Dr', amount: 10370, remarks: 'Total Prepaid' },
  { ledgerId: 11, dc: 'Cr', amount: 400, remarks: 'Due Agent (CC)' },
  { ledgerId: 13, dc: 'Cr', amount: 900, remarks: 'Freight Difference' },
  { ledgerId: 105, dc: 'Dr', amount: 45, remarks: 'TDS On Comm.' },
  { ledgerId: 106, dc: 'Cr', amount: 207, remarks: 'TDS On Contract' },
  { ledgerId: 108, dc: 'Dr', amount: 466.65, remarks: 'GST SGST' },
  { ledgerId: 109, dc: 'Dr', amount: 466.65, remarks: 'GST CGST' },
  { ledgerId: 104, dc: 'Cr', amount: 9841.3, remarks: 'Due to Airline' },
]);
const sideTotal = (details, dc) =>
  Math.round(details.filter((line) => line.dc === dc).reduce((sum, line) => sum + line.amount, 0) * 100) / 100;
same([sideTotal(posted.details, 'Dr'), sideTotal(posted.details, 'Cr')], [11348.3, 11348.3], 'the voucher balances');
same(
  [posted.refNo, posted.narration, posted.totals.dueToAirline],
  ['EK/CSR/221', 'CSR EMIRATES 1st Fortnight Nov-2026, Inv EK/CSR/221 - 2 AWB', 9841.3],
);
same(
  csrPostingOf(cleanCsrHeader({ ...typed, isGst: 0 }), awbs).details.length,
  8,
  'the freight GST is posted with or without its tick',
);
// an IATA agent's CSR with GST on the due-agent charges; and a fortnight in which the airline owes the agent
const withAgentGst = csrPostingOf(cleanCsrHeader({ ...typed, partyType: 'IATA Agent', partyInvoiceNo: '' }), awbs);
same(
  [withAgentGst.details[7], withAgentGst.details[8].amount, withAgentGst.narration],
  [
    { ledgerId: 110, dc: 'Dr', amount: 72, remarks: 'GST On Due Agent IGST' },
    9913.3,
    'CSR EMIRATES 1st Fortnight Nov-2026 - 2 AWB',
  ],
);
const owed = csrPostingOf(
  cleanCsrHeader({
    ...typed,
    isTdsOnComm: 0,
    isTdsOnContract: 0,
    sgstAmount: 0,
    cgstAmount: 0,
    dueAgentCc: 400,
    freightDifference: 0,
  }),
  [{ ...awbs[1] }],
);
same(owed.details, [
  { ledgerId: 11, dc: 'Cr', amount: 400, remarks: 'Due Agent (CC)' },
  { ledgerId: 104, dc: 'Dr', amount: 400, remarks: 'Due to Airline' },
]);

console.log('CSR Posting rules: ' + checks + ' checks pass');
