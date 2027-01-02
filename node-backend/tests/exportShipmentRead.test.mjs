import assert from 'node:assert/strict';
import { test } from 'node:test';
import { districtCodeFor, districtOfOrigin, firstSwInfoRows } from '../../frontend/src/utils/swInfoFirstRows.js';
import { withBranchDistrict } from '../../frontend/src/utils/exportItemForm.js';
import {
  adCodeOf,
  assumedPaymentNature,
  bestDgftBranch,
  buyerOfInvoice,
  countryOf,
  customsLocationOf,
  foreignPortOf,
  matchExporter,
  settledSchemeCode,
  officeMarksFor,
  headerFromShipment,
  invoiceChargeRows,
  invoiceExtract,
  invoiceExtras,
  manufacturerOfPapers,
  rateForAmount,
  itemExtras,
  itemsForJob,
  nameInOneLine,
  packageCodeOf,
  itemsWithPaperTax,
  sbUnitOf,
  schemeCodeFromPapers,
  sheetText,
  shipmentOfInvoice,
  shipmentWarnings,
} from '../../frontend/src/utils/exportShipmentRead.js';

// two real shipments of 26-Dec-2026 as the papers give them (figures only, as checked against the checklists)
const LENSES = {
  exporter: {
    name: 'Exporter One Pvt. Ltd.',
    iec: '0288049306',
    gstin: '06AABCG0673M2ZI',
    adCode: '6680002',
    state: 'Haryana',
    district: 'Gurugram',
  },
  consignee: { name: 'Buyer Trading Ltd t/as Corr', address: 'Unit 58, Dublin 13', country: 'Ireland' },
  portOfLoading: 'IGI Airport, New Delhi',
  portOfDischarge: 'Dublin',
  destinationCountry: 'Ireland',
  packages: 4,
  packageKind: 'Cardboard Box',
  grossWeightKg: 50,
  netWeightKg: 46,
  marks: '\u201CIncentive/Refund will be claimed (We Intent to Claim RODTEP Benefits)\u201D',
  commissionPercent: 12.5,
  igstStatus: 'P',
  endUse: '',
  claims: { rodtep: true },
  invoices: [
    {
      invoiceNo: 'ERX/26/SYS/2160',
      invoiceDate: '2026-12-26',
      currency: 'EUR',
      incoterm: 'Ex- Works',
      totalValue: 3268.56,
      freight: 0,
      insurance: 0,
      paymentDays: 180,
      items: [
        { desc: 'Ophthalmic Lenses', ritc: '90015000', qty: 2280, unit: 'PCS', unitPrice: 1.43358, amount: 3268.56 },
      ],
    },
  ],
  notes: [],
};
const HOSES = {
  exporter: { iec: '0598003851', branchCode: '43', adCode: '6480003-2900009' },
  consignee: { name: 'Warehouse Associates Inc.' },
  buyer: { name: 'Cummins Inc' },
  packages: 1,
  grossWeightKg: 147.08,
  netWeightKg: 119.95,
  igstStatus: 'P',
  endUse: 'GNX200',
  claims: { drawback: true, rodtep: true },
  invoices: [
    {
      invoiceNo: '2800008510',
      currency: 'USD',
      incoterm: 'DDP',
      totalValue: 4260.6,
      freight: 364.438,
      insurance: 0.591,
      paymentDays: 180,
      items: [
        { desc: 'TEFLON HOSE ASSY. PN 3685986', ritc: '84099990', qty: 75, unitPrice: 3.33, amount: 249.75 },
        { desc: 'CONNECTION,TUR OIL DRAIN PN 3689146', ritc: '84099990', qty: 15, unitPrice: 22.99, amount: 344.85 },
        { desc: 'TEFLON HOSE ASSY. PN 5335763', ritc: '84099990', qty: 300, unitPrice: 2.52, amount: 756 },
        { desc: 'HOSE, FLEXIBLE PN 5253098', ritc: '84099990', qty: 500, unitPrice: 5.82, amount: 2910 },
      ],
    },
  ],
  notes: [],
};

// the saved exporters as the Exporter box lists them: one entry per address
const SAVED = [
  {
    partyId: 1,
    partyName: 'AUTO PARTS LTD',
    taxId: '0598003851',
    panNumber: 'AAACI0645J',
    branchSrNo: '36',
    address1: 'PLOT NO.14/6, DELHI MATHURA ROAD',
    address2: '',
    city: 'FARIDABAD',
    pinCode: '121003',
    gstin: '06AAACI0645J1ZS',
  },
  {
    partyId: 1,
    partyName: 'AUTO PARTS LTD',
    taxId: '0598003851',
    panNumber: 'AAACI0645J',
    branchSrNo: '43',
    address1: 'PLOT NO. 2,3 AND B-42, 49-50 KM STONE',
    address2: 'PRITHALA',
    city: 'PALWAL',
    pinCode: '121102',
    gstin: '06AAACI0645J1ZS',
  },
  {
    partyId: 2,
    partyName: 'LENS LAB PRIVATE LIMITED',
    taxId: '0288049306',
    panNumber: 'AABCG0673M',
    branchSrNo: '7',
    address1: 'A 15, INFOCITY',
    address2: 'SECTOR 33-34',
    city: 'GURGAON',
    pinCode: '122201',
    gstin: '06AABCG0673M2ZI',
  },
  {
    partyId: 3,
    partyName: 'LENS LAB TRADERS',
    taxId: '0511111111',
    panNumber: 'AAAAA1111A',
    branchSrNo: '',
    address1: 'KAROL BAGH',
    city: 'DELHI',
    pinCode: '110005',
    gstin: '',
  },
];

test('the exporter is found by IEC and its only address is taken', () => {
  const match = matchExporter(SAVED, {
    name: 'Lens Lab Pvt. Ltd.',
    iec: '0288049306',
    address: 'Plot no A-15 Infocity Sector-34, Gurugram - 122001',
  });
  assert.equal(match.option.partyId, 2);
  assert.equal(match.sure, true);
  assert.equal(match.addresses, 1);
});

test('among several addresses the branch code printed on the invoice decides', () => {
  const palwal = matchExporter(SAVED, {
    iec: '0598003851',
    branchCode: 'BRANCH CODE-43',
    address: 'Plot No. 2,3 and B-42, Delhi Mathura Road, Prithala',
  });
  assert.equal(palwal.option.branchSrNo, '43');
  assert.equal(palwal.sure, true);
  assert.match(palwal.why, /same branch code 43/);
  assert.equal(matchExporter(SAVED, { iec: '0598003851', branchCode: '36' }).option.branchSrNo, '36');
});

test('without a branch code the PIN and the address words decide', () => {
  const match = matchExporter(SAVED, {
    iec: '0598003851',
    address: 'PLOT NO. 14/6, Delhi Mathura Road, FARIDABAD, HARYANA-121003 (INDIA)',
  });
  assert.equal(match.option.branchSrNo, '36');
  assert.equal(match.sure, true);
  assert.match(match.why, /PIN 121003/);
});

test('an address that fits no branch better than another is left to the operator', () => {
  const match = matchExporter(SAVED, { iec: '0598003851', address: 'Regd. Office: Nehru Place, New Delhi' });
  assert.equal(match.sure, false);
  assert.equal(match.addresses, 2);
});

test('no IEC: the PAN inside the GSTIN finds the exporter; a name alone never does', () => {
  assert.equal(matchExporter(SAVED, { gstin: '06AABCG0673M2ZI' }).option.partyId, 2);
  assert.equal(matchExporter(SAVED, { name: 'LENS LAB TRADERS' }), null);
  assert.equal(matchExporter(SAVED, { iec: '0999999999' }), null);
  assert.equal(matchExporter([], { iec: '0288049306' }), null);
});

test('of the branches DGFT lists, the one the invoice address points at is offered first', () => {
  const dgft = [
    {
      branchCode: '36',
      address1: 'PLOT NO.14/6',
      address2: 'DELHI MATHURA ROAD',
      city: 'FARIDABAD',
      pinCode: '121003',
      gstin: '',
    },
    {
      branchCode: '43',
      address1: 'PLOT NO. 2,3 AND B-42',
      address2: 'PRITHALA',
      city: 'PALWAL',
      pinCode: '121102',
      gstin: '',
    },
  ];
  assert.deepEqual(bestDgftBranch(dgft, { branchCode: '43' }), { index: 1, sure: true, why: 'same branch code 43' });
  assert.equal(bestDgftBranch(dgft, { address: 'Plot 14/6 Delhi Mathura Road Faridabad 121003' }).index, 0);
  assert.deepEqual(bestDgftBranch(dgft, { address: 'Nehru Place, New Delhi' }), { index: -1, sure: false, why: '' });
  assert.equal(bestDgftBranch([], {}).index, -1);
});

test('a sheet becomes lines of text without its empty cells and rows', () => {
  assert.equal(sheetText([['Invoice No', '', ' 25 '], [], [null, 'TOTAL', 100]]), 'Invoice No | 25\nTOTAL | 100');
  assert.equal(sheetText(null), '');
});

test('the AD code is the seven digits, however the papers write it', () => {
  assert.equal(adCodeOf('6480003-2900009'), '6480003');
  assert.equal(adCodeOf('JP Morgan AD Code: 6680002'), '6680002');
  assert.equal(adCodeOf('HSBC'), '');
});

test('an empty job gets the AD code, consignee and its address, packages, weights and marks; without the masters the places are only shown', () => {
  const { rows, patch } = headerFromShipment(LENSES, {});
  assert.deepEqual(patch, {
    adCode: '6680002',
    consigneeName: 'BUYER TRADING LTD T/AS CORR',
    autoField_14: '4',
    autoField_18: '50',
    autoField_19: '46',
    autoField_16: '"INCENTIVE/REFUND WILL BE CLAIMED (WE INTENT TO CLAIM RODTEP BENEFITS)"',
    grWtUnit: 'KGS',
    consigneeAddress1: 'UNIT 58, DUBLIN 13',
    consigneeAddress2: '',
    consigneeAddress3: '',
    consigneeAddress4: '',
    pkgsUnit: 'BOX',
    // the PAN the papers do not print is the one inside the exporter's GSTIN
    autoField_12: 'AABCG0673M',
  });
  assert.equal(rows.find((row) => row.label === 'IEC').state, 'show');
  assert.equal(rows.find((row) => row.label === 'Port of discharge').value, 'Dublin - choose it on the SB Header');
  assert.equal(rows.find((row) => row.label === 'Country of destination').state, 'show');
  assert.match(rows.find((row) => row.label === 'Claims').value, /^RoDTEP - /);
});

test('a box the operator filled stays as it is', () => {
  const { rows, patch } = headerFromShipment(LENSES, {
    adCode: '1234567',
    autoField_18: '51.500',
    autoField_14: '0',
    consigneeId: 9,
  });
  assert.equal(patch.adCode, undefined);
  assert.equal(patch.autoField_18, undefined);
  assert.equal(patch.autoField_14, '4');
  assert.equal(patch.consigneeName, undefined);
  assert.deepEqual(
    rows.find((row) => row.label === 'AD Code'),
    { label: 'AD Code', value: '6680002', key: 'adCode', state: 'kept', now: '1234567' },
  );
  assert.equal(rows.find((row) => row.label === 'Consignee').state, 'show');
});

test('the invoice gets the commission of the mail on FOB, the payment days and DP when the papers name no nature', () => {
  assert.deepEqual(invoiceExtras(LENSES), {
    commissionRate: '12.5',
    commType: 'FOB',
    commissionCurr: 'EUR',
    pymtPeriod: '180',
    pymtNature: 'DP',
  });
  assert.deepEqual(invoiceExtras(HOSES), { pymtPeriod: '180', pymtNature: 'DP' });
  // with freight in the invoice (CIF, C&F, DDP) the commission is of the invoice value, as iCAFFE takes it
  const withTerms = (incoterm, more = {}) =>
    invoiceExtras({ commissionPercent: 5.3, invoices: [{ currency: 'USD', incoterm, ...more }] }).commType;
  assert.equal(withTerms('DDP', { insurance: 51.32 }), 'CIF');
  assert.equal(withTerms('C&F'), 'CIF');
  assert.equal(withTerms('CIF'), 'CIF');
  assert.equal(withTerms('Ex-Works'), 'FOB');
  assert.equal(withTerms('FOB'), 'FOB');
  assert.equal(withTerms(''), 'FOB');
  assert.equal(invoiceExtract(LENSES).buyerName, 'Buyer Trading Ltd t/as Corr');
  assert.equal(invoiceExtract(HOSES, 3).invoiceNo, undefined);
});

test('the items get the IGST status and an end use code that looks like one', () => {
  assert.deepEqual(itemExtras(LENSES), { igstPayStatus: 'Export Against Payment (P)' });
  assert.deepEqual(itemExtras(HOSES), { igstPayStatus: 'Export Against Payment (P)', endUse: 'GNX200' });
  assert.deepEqual(itemExtras({ igstStatus: 'lut', endUse: 'general' }), { igstPayStatus: 'Export Under Bond (LUT)' });
});

test("the nature of payment comes from the papers or the exporter's rules, else DP - or NA on an NFEI job", () => {
  const withNature = (more) => ({ invoices: [{ ...LENSES.invoices[0], ...more }] });
  const natureLine = (shipment) => shipmentWarnings(shipment).filter((line) => line.startsWith('Nature of Payment'));
  // read from the papers: it goes on the invoice and the operator is told where it came from
  assert.equal(
    invoiceExtras(
      withNature({ paymentNature: 'dp', paymentTerms: 'Direct payment within 180 days', paymentNatureFrom: 'papers' }),
    ).pymtNature,
    'DP',
  );
  assert.deepEqual(
    natureLine(
      withNature({ paymentNature: 'DP', paymentTerms: 'Direct payment within 180 days', paymentNatureFrom: 'papers' }),
    ),
    [
      'Nature of Payment DP is taken from the papers ("Direct payment within 180 days") - check it on the Invoices tab.',
    ],
  );
  // put by the Export AI Rules: on the invoice, and said by the rules' own line - not twice
  assert.equal(invoiceExtras(withNature({ paymentNature: 'AP', paymentNatureFrom: 'rules' })).pymtNature, 'AP');
  assert.deepEqual(natureLine(withNature({ paymentNature: 'AP', paymentNatureFrom: 'rules' })), []);
  // a credit period alone, or a code the Invoices tab does not know, is no nature: DP is put and the window says so
  assert.equal(invoiceExtras(withNature({ paymentTerms: '180 days from invoice date' })).pymtNature, 'DP');
  assert.equal(invoiceExtras(withNature({ paymentNature: 'OPEN ACCOUNT' })).pymtNature, 'DP');
  assert.deepEqual(natureLine(withNature({ paymentTerms: '180 days from invoice date' })), [
    'Nature of Payment is not said on the papers ("180 days from invoice date") - DP (direct payment) is put, as for every invoice that does not say it. Change it on the Invoices tab if the payment comes another way (AP, LC, DA).',
  ]);
  // an NFEI job brings no payment: NA, unless the papers do name a nature
  const nfeiJob = { nfeiFlag: 'Yes' };
  assert.equal(assumedPaymentNature(nfeiJob), 'NA');
  assert.equal(assumedPaymentNature({ nfeiFlag: 'NO' }), 'DP');
  assert.equal(invoiceExtras(withNature({}), 0, nfeiJob).pymtNature, 'NA');
  assert.equal(
    invoiceExtras(withNature({ paymentNature: 'AP', paymentNatureFrom: 'papers' }), 0, nfeiJob).pymtNature,
    'AP',
  );
  assert.deepEqual(
    shipmentWarnings(withNature({}), 0, nfeiJob).filter((line) => line.startsWith('Nature of Payment')),
    [
      'Nature of Payment is not said on the papers - NA is put, as the job is NFEI (no payment comes). Change it on the Invoices tab if that is not so.',
    ],
  );
});

test('the two real shipments read clean, and what is wrong is said', () => {
  // what is always said: the end use (read or missing), whether the papers settle the scheme, the nature of payment,
  // and the office's own line for Marks & Numbers when the papers give none
  const standing = (line) =>
    /^End use |^No end use was read|settle the scheme code|scheme (19|21) is put|^Nature of Payment |^Marks & Numbers: /.test(
      line,
    );
  // both invoices are against payment of IGST and print no rate of it: that is said on each, and is the one thing
  // of them still to fill
  const noIgstRate = (line) =>
    /^IGST Status is Export Against Payment \(P\) but the papers print no IGST rate/.test(line);
  const doubts = (shipment, ...rest) =>
    shipmentWarnings(shipment, ...rest).filter((line) => !standing(line) && !noIgstRate(line));
  assert.equal(shipmentWarnings(LENSES).filter(noIgstRate).length, 1);
  assert.equal(shipmentWarnings(HOSES).filter(noIgstRate).length, 1);
  // an item that prints its own rate needs no such line
  const withRate = {
    ...LENSES,
    invoices: [{ ...LENSES.invoices[0], items: LENSES.invoices[0].items.map((item) => ({ ...item, igstRate: 5 })) }],
  };
  assert.equal(shipmentWarnings(withRate).filter(noIgstRate).length, 0);
  assert.deepEqual(doubts(LENSES), []);
  assert.deepEqual(doubts(HOSES), []);
  assert.deepEqual(shipmentWarnings(LENSES).filter(standing), [
    'No end use was read - enter it on the Items tab.',
    'The papers do not settle the scheme code - choose it above (Scheme for all items) or on the Items tab.',
    'Nature of Payment is not said on the papers - DP (direct payment) is put, as for every invoice that does not say it. Change it on the Invoices tab if the payment comes another way (AP, LC, DA).',
  ]);
  assert.match(shipmentWarnings(HOSES).filter(standing)[0], /^End use GNX200\. Change it on the Items tab/);
  const noFreight = {
    ...HOSES,
    invoices: [{ ...HOSES.invoices[0], freight: 0, items: HOSES.invoices[0].items.slice(0, 3) }],
  };
  const warnings = doubts(noFreight, 0, { shipperIec: '0288049306' });
  assert.equal(warnings.length, 3);
  assert.match(warnings[0], /add up to 1350\.60 but the invoice total read is 4260\.60/);
  assert.match(warnings[1], /terms are DDP but no freight/);
  assert.match(warnings[2], /IEC 0598003851, the exporter on the job is 0288049306/);
  assert.match(
    shipmentWarnings({ invoices: [{ items: [{ ritc: '9001' }] }, {}] }).join('|'),
    /no 8 digit RITC.*2 invoices were read/,
  );
});

test('what the server set right is shown first, and a rupee invoice with IGST says so', () => {
  const shipment = {
    corrections: ['Invoice A1: the total printed, 1050.00, has 5% tax of 50.00 in it.', 'Invoice B2: something else.'],
    notes: ['AD code from the mail'],
    invoices: [
      {
        invoiceNo: 'A1',
        currency: 'INR',
        totalValue: 1000,
        igstAmountInr: 50,
        taxableValueInr: 1000,
        items: [{ ritc: '90015000', amount: 1000 }],
      },
    ],
  };
  const warnings = shipmentWarnings(shipment, 0, {});
  assert.match(warnings[0], /^Invoice A1:/);
  assert.equal(
    warnings.some((line) => line.startsWith('Invoice B2')),
    false,
  );
  assert.equal(
    warnings.some((line) => /items add up/.test(line)),
    false,
  );
  assert.equal(
    warnings.some((line) => /IGST 50\.00 on a taxable value of 1000\.00/.test(line)),
    true,
  );
  assert.equal(
    warnings.some((line) => /is in INR/.test(line)),
    true,
  );
  assert.equal(
    itemExtras({ invoices: [{ igstAmountInr: 50 }] }).igstPayStatus,
    itemExtras({ igstStatus: 'P' }).igstPayStatus,
  );
  // papers that say nothing: the office's rule, by whether the exporter is registered (see the test below)
  assert.equal(itemExtras({ invoices: [{}] }).igstPayStatus, 'Not Applicable (NA)');
});

test('with several invoices each one brings its own consignee, weights, commission and notes (seen 26-Dec-2026)', () => {
  const shipment = {
    exporter: { iec: '0598003851' },
    consignee: { name: '' },
    commissionPercent: 0,
    packages: 11,
    notes: [
      'AD code is printed as 6480003-2900009; 6480003 is used.',
      'Consignee for 9555 and 9576: TM Inc.',
      '9580 amount in words reads USD 3,097.00.',
      'Commission applies only to 9580, 9581, 9523 and 9583, not to 9555.',
    ],
    invoices: [
      {
        invoiceNo: '2800009555',
        consignee: { name: 'TM INC' },
        packages: 4,
        grossWeightKg: 210.5,
        notes: ['2800009555: port printed as LOWA.'],
      },
      { invoiceNo: '2800009580', consignee: { name: 'WAREHOUSE ASSOCIATES' }, commissionPercent: 5.3, packages: 0 },
    ],
  };
  const first = shipmentOfInvoice(shipment, 0);
  assert.equal(first.consignee.name, 'TM INC');
  assert.equal(first.packages, 4);
  assert.equal(first.commissionPercent, 0);
  assert.deepEqual(first.notes, [
    'AD code is printed as 6480003-2900009; 6480003 is used.',
    'Consignee for 9555 and 9576: TM Inc.',
    'Commission applies only to 9580, 9581, 9523 and 9583, not to 9555.',
    '2800009555: port printed as LOWA.',
  ]);
  assert.equal(first.hiddenNotes, 1);
  const second = shipmentOfInvoice(shipment, 1);
  assert.equal(second.consignee.name, 'WAREHOUSE ASSOCIATES');
  assert.equal(second.commissionPercent, 5.3);
  assert.equal(second.packages, 11); // the invoice gave none: the shipment's stays
  assert.equal(second.notes.includes('Consignee for 9555 and 9576: TM Inc.'), false);
  assert.equal(headerFromShipment(second, {}).patch.consigneeName, 'WAREHOUSE ASSOCIATES');
  assert.equal(invoiceExtras(second, 1).commissionRate, '5.3');
  assert.equal(
    shipmentWarnings(second, 1, {}).some((line) => /1 more line\(s\) are about the other invoices/.test(line)),
    true,
  );
  // one invoice: nothing is ever hidden
  const single = shipmentOfInvoice({ notes: ['About 9999 only'], invoices: [{ invoiceNo: 'A1' }] }, 0);
  assert.deepEqual([single.notes, single.hiddenNotes], [['About 9999 only'], 0]);
});

test('a service charge and "less imported frames" go to Pack Charge and Other Deduction, as on the approved checklists', () => {
  // invoice ERX/26/DEC/0511 against checklist job 33300 (26-Dec-2026): item 974.52, FOB 851.52, pack 82, deduction 205
  const invoice = {
    invoiceNo: 'ERX/26/DEC/0511',
    currency: 'EUR',
    incoterm: 'Ex-Works',
    totalValue: 851.52,
    paymentDays: 180,
    addedCharges: [{ label: 'Service Charge', amount: 82 }],
    deductions: [{ label: 'Less Imported Frames', amount: 205 }],
    items: [{ ritc: '90041000', qty: 41, unitPrice: 23.76878, amount: 974.52 }],
  };
  const extras = invoiceExtras({ invoices: [invoice] }, 0);
  assert.deepEqual(
    [extras.value, extras.packingAmount, extras.packingCurr, extras.otherAmount, extras.otherCurr, extras.pymtPeriod],
    ['974.52', '82', 'EUR', '205', 'EUR', '180'],
  );
  const warnings = shipmentWarnings({ invoices: [invoice] }, 0, {});
  assert.equal(
    warnings.some((line) => /adds Service Charge 82\.00 - it goes into Pack Charge/.test(line)),
    true,
  );
  assert.equal(
    warnings.some((line) => /takes off Less Imported Frames 205\.00 - it goes into Other Deduction/.test(line)),
    true,
  );
  assert.equal(
    warnings.some((line) => /add up to/.test(line)),
    false,
  );
  // an invoice without such lines keeps the value read
  assert.equal(invoiceExtras({ invoices: [{ currency: 'EUR', totalValue: 500 }] }, 0).value, undefined);
  // lines that do not explain the total still raise the usual doubt
  const off = { ...invoice, totalValue: 900 };
  assert.equal(
    shipmentWarnings({ invoices: [off] }, 0, {}).some((line) =>
      /with these lines add up to 851\.52 but the invoice total read is 900\.00/.test(line),
    ),
    true,
  );
});

test('the items go on the job as on the approved checklist 33300: NOS, scheme 21, RoDTEP and Reward Y, the tax of the tax invoice', () => {
  const shipment = {
    igstStatus: 'P',
    endUse: 'GNX100',
    endUseReason: 'finished goods for sale',
    isEou: true,
    claims: { rodtep: true },
    invoices: [
      {
        invoiceNo: 'ERX/26/DEC/0511',
        currency: 'EUR',
        totalValue: 851.52,
        taxableValueInr: 82451,
        igstAmountInr: 4123,
        items: [{ ritc: '90041000', qty: 41, unit: 'Pcs', amount: 974.52 }],
      },
    ],
  };
  const read = [{ ritc: '90041000', qty: '41', unit: 'PCS', rateUnit: 'PCS', totalFc: '974.52', scheme: '' }];
  const schemes = [
    { code: '19', desc: 'DRAWBACK' },
    { code: '21', desc: 'EOU/EPZ/SEZ/EHTP/STP' },
  ];
  const [item] = itemsForJob({
    shipment,
    invoiceIndex: 0,
    items: read,
    schemes,
    rodteps: [{ tariffItem: '90041000', rate: 0.3 }],
    job: {},
  });
  assert.deepEqual(
    [
      item.unit,
      item.rateUnit,
      item.scheme,
      item.rodtep,
      item.reward,
      item.rewardItem,
      item.endUse,
      item.taxableValue,
      item.igstRate,
      item.igstAmt,
    ],
    ['NOS', 'NOS', '21 - EOU/EPZ/SEZ/EHTP/STP', 'Y', 'Y', 'Y', 'GNX100', '82451.00', '5', '4123.00'],
  );
  assert.match(item.igstPayStatus, /\(P\)/);
  assert.equal(invoiceExtras(shipment, 0).igstBasedOn, 'MANUAL');
  // an RITC that is not in the RoDTEP schedule gets N, and a scheme the papers do not settle is left for the operator
  const [other] = itemsForJob({
    shipment: { ...shipment, isEou: false },
    invoiceIndex: 0,
    items: read,
    schemes,
    rodteps: [{ tariffItem: '90041000' }],
    job: {},
  });
  assert.deepEqual([other.scheme, other.rodtep], ['', undefined]);
  const [barred] = itemsForJob({
    shipment,
    invoiceIndex: 0,
    items: read,
    schemes,
    rodteps: [{ tariffItem: '11111111' }],
    job: {},
  });
  assert.equal(barred.rodtep, 'N');
  const warnings = shipmentWarnings(shipment, 0, {});
  assert.equal(
    warnings.some((line) => /^End use GNX100 - finished goods for sale\./.test(line)),
    true,
  );
  assert.equal(
    warnings.some((line) => /100% EOU - scheme 21/.test(line)),
    true,
  );
});

test('under LUT the tax of a tax invoice is not put on the items, and a drawback serial means scheme 19 (checklist 33318)', () => {
  const shipment = {
    igstStatus: 'LUT',
    invoices: [
      { currency: 'USD', taxableValueInr: 83393.1, igstAmountInr: 15010.58, items: [{ drawbackSerial: '8708B' }] },
    ],
  };
  const read = [{ totalFc: '1367.00', unit: 'NOS' }];
  assert.deepEqual(itemsWithPaperTax(shipment, 0, read), read);
  assert.equal(invoiceExtras(shipment, 0).igstBasedOn, undefined);
  assert.equal(schemeCodeFromPapers(shipment, shipment.invoices[0].items[0]), '19');
  assert.equal(schemeCodeFromPapers({ isEou: false }, {}), '');
});

test('each item pays the rate on its own taxable value and the last takes the rest, as the office checklist has it', () => {
  // iCAFFE job 33401 (invoice 2450009582): USD 171.30 / 1,704.22 / 2,160.00 at 91.50, IGST 18%, in all 66,464.69
  const shipment = { igstStatus: 'P', invoices: [{ taxableValueInr: 369250.08, igstAmountInr: 66464.69 }] };
  const shared = itemsWithPaperTax(shipment, 0, [
    { totalFc: '171.30' },
    { totalFc: '1704.22' },
    { totalFc: '2160.00' },
  ]);
  assert.deepEqual(
    shared.map((item) => item.taxableValue),
    ['15673.95', '155936.13', '197640.00'],
  );
  assert.deepEqual(
    shared.map((item) => item.igstAmt),
    ['2821.31', '28068.50', '35574.88'],
  );
  assert.deepEqual(
    shared.map((item) => item.igstRate),
    ['18', '18', '18'],
  );
  // a half paisa goes up (job 33411: 18% of 317,276.25 is 57,109.725, filed as 57,109.73)
  const halves = itemsWithPaperTax(
    { igstStatus: 'P', invoices: [{ taxableValueInr: 353944.88, igstAmountInr: 63710.54 }] },
    0,
    [{ totalFc: '3467.50' }, { totalFc: '400.75' }],
  );
  assert.deepEqual(
    halves.map((item) => [item.taxableValue, item.igstAmt]),
    [
      ['317276.25', '57109.73'],
      ['36668.63', '6600.81'],
    ],
  );
  // a paper whose tax is no GST rate (16.4%) is still shared by value, and adds up
  const odd = itemsWithPaperTax({ igstStatus: 'P', invoices: [{ taxableValueInr: 1000, igstAmountInr: 164 }] }, 0, [
    { totalFc: '250' },
    { totalFc: '750' },
  ]);
  assert.deepEqual(
    odd.map((item) => item.igstAmt),
    ['41.00', '123.00'],
  );
});

test('the tax of the paper is shared over several items by their value and adds up to the paisa', () => {
  const shipment = { igstStatus: 'P', invoices: [{ taxableValueInr: 1000.01, igstAmountInr: 180 }] };
  const shared = itemsWithPaperTax(shipment, 0, [{ totalFc: '100' }, { totalFc: '200' }, { totalFc: '700' }]);
  assert.deepEqual(
    shared.map((item) => item.taxableValue),
    ['100.00', '200.00', '700.01'],
  );
  assert.deepEqual(
    shared.map((item) => item.igstAmt),
    ['18.00', '36.00', '126.00'],
  );
  assert.equal(shared[0].igstRate, '18');
});

test('the units of an invoice become the units Customs takes', () => {
  assert.deepEqual(['Pcs', 'PCS.', 'pieces', 'Nos', 'Each', 'Kg', 'kgs', 'MTR', ''].map(sbUnitOf), [
    'NOS',
    'NOS',
    'NOS',
    'NOS',
    'NOS',
    'KGS',
    'KGS',
    'MTR',
    '',
  ]);
});

test('a buyer that is not the consignee goes into the buyer boxes of the invoice (checklist 33300)', () => {
  const shipment = {
    consignee: { name: 'Adam Fletcher / Avery Stephen C/O UPS' },
    buyer: {
      name: 'Bolle UK',
      address: 'Unit C83 Barwell Business Park Leatherrhead Road, Chessington Surrey, KT9 2NY',
    },
  };
  assert.deepEqual(buyerOfInvoice(shipment), {
    consigneeSame: 'N',
    buyer: 'BOLLE UK',
    buyerName: 'BOLLE UK',
    buyerAddress1: 'UNIT C83 BARWELL BUSINESS PARK',
    buyerAddress2: 'LEATHERRHEAD ROAD',
    buyerAddress3: 'CHESSINGTON SURREY, KT9 2NY',
    buyerAddress4: '',
  });
  // the same party written a little differently, or no buyer at all, leaves the invoice to follow the SB Header
  assert.deepEqual(buyerOfInvoice({ consignee: { name: 'BOLLE U.K.' }, buyer: { name: 'Bolle UK' } }), {});
  assert.deepEqual(buyerOfInvoice({ consignee: { name: 'X' }, buyer: {} }), {});
});

test('a new item starts with the six SW Info rows of the item form, RoDTEP claim included (checklist 33300)', () => {
  const rows = firstSwInfoRows({
    item: { qty: '41', unit: 'NOS', rodtep: 'Y' },
    stateCode: '06',
    districtCode: '62',
    tariffUnit: 'NOS',
    scheduleUnit: '',
    firstId: 1,
  });
  assert.deepEqual(
    rows.map((one) => [one.swInfoField1, one.swInfoField2, one.swInfoField3, one.swInfoField5, one.swInfoField6]),
    [
      ['ORC', 'STO', '06', '', ''],
      ['ORC', 'DOO', '62', '', ''],
      ['ORC', 'EPT', 'NCPTI', '', ''],
      ['DTY', 'GCESS', '', '0', 'INR'],
      ['CHR', 'SQC', '', '41', 'NOS'],
      ['DTY', 'RDT', 'RODTEPY', '41', 'NOS'],
    ],
  );
  // an item invoiced in NOS whose RITC is counted in KGS: the quantity is left for the operator (checklist 33318)
  const inKgs = firstSwInfoRows({
    item: { qty: '100', unit: 'NOS', rodtep: 'Y' },
    stateCode: '06',
    districtCode: '',
    tariffUnit: 'KGS',
    firstId: 1,
  });
  assert.deepEqual(
    [inKgs[4].msr, inKgs[4].uqc, inKgs[5].code, inKgs[5].msr, inKgs[5].uqc],
    ['', 'KGS', 'RODTEPY', '', 'KGS'],
  );
  assert.equal(firstSwInfoRows({ item: { qty: '5', unit: 'NOS', rodtep: 'N' }, firstId: 1 })[5].code, 'RODTEPN');
  // pieces are numbers: 2352 PCS of an item the tariff counts in NOS go as 2352 NOS (iCAFFE sea job 33461)
  const inPieces = firstSwInfoRows({ item: { qty: '2352', unit: 'PCS', rodtep: 'Y' }, tariffUnit: 'NOS', firstId: 1 });
  assert.deepEqual(
    [inPieces[4].msr, inPieces[4].uqc, inPieces[5].msr, inPieces[5].uqc],
    ['2352', 'NOS', '2352', 'NOS'],
  );
  // ... unless the packing list gave the item's own net weight: that is the quantity in KGS (checklist 33401)
  const weighed = firstSwInfoRows({
    item: { qty: '98', unit: 'NOS', rodtep: 'Y', netWeightKg: '186.592' },
    tariffUnit: 'KGS',
    firstId: 1,
  });
  assert.deepEqual(
    [weighed[4].msr, weighed[4].uqc, weighed[5].msr, weighed[5].uqc],
    ['186.592', 'KGS', '186.592', 'KGS'],
  );
  // a weight is not a quantity in metres or pieces, and an item sold by weight keeps its own quantity
  const inMetres = firstSwInfoRows({
    item: { qty: '10', unit: 'NOS', netWeightKg: '4' },
    tariffUnit: 'MTR',
    firstId: 1,
  });
  assert.equal(inMetres[4].msr, '');
  const byWeight = firstSwInfoRows({
    item: { qty: '250', unit: 'KGS', netWeightKg: '248.5' },
    tariffUnit: 'KGS',
    firstId: 1,
  });
  assert.equal(byWeight[4].msr, '250');
});

test('a rate printed with more decimals than its amount becomes the rate that gives the amount', () => {
  // invoice 2450009582: 15 x 11.4203 = 171.3045, printed 171.30 - with 11.4203 the items came to 0.41 more than the invoice
  assert.equal(rateForAmount(15, 11.4203, 171.3049), 11.42);
  assert.equal(rateForAmount(98, 17.39, 1704.22), 17.39);
  assert.equal(rateForAmount(400, 5.4, 2160), 5.4);
  // no rate gives 10.00 for 3 pieces exactly: the nearest one within half a paisa is taken
  assert.equal(rateForAmount(3, 3.33, 10), 3.33333);
  assert.equal(rateForAmount(0, 5, 10), 5);
  assert.equal(rateForAmount(4, 2.5, 0), 2.5);
});

test('what the papers say about the kind of export settles the scheme, the payment and the header', () => {
  const item = { desc: 'SAMPLE', drawbackSerial: '840999B' };
  assert.equal(schemeCodeFromPapers({ isNfei: true, claims: { rosctl: true } }, item), '99');
  assert.equal(schemeCodeFromPapers({ claims: { rosctl: true } }, item), '60');
  assert.equal(schemeCodeFromPapers({ claims: {} }, item), '19');
  assert.equal(schemeCodeFromPapers({ isEou: true }, {}), '21');
  const nfei = {
    isNfei: true,
    nfeiReason: 'No commercial value',
    exporter: { gstin: '06AAACI0645J1ZS', pan: 'aaaci0645j' },
    invoices: [{ currency: 'USD', items: [{}] }],
  };
  assert.equal(invoiceExtras(nfei, 0, {}).pymtNature, 'NA');
  const { patch, rows } = headerFromShipment(nfei, {});
  assert.deepEqual([patch.nfeiFlag, patch.autoField_12], ['Yes', 'AAACI0645J']);
  assert.equal(rows.find((row) => row.label === 'NFEI').state, 'put');
  assert.equal(
    headerFromShipment(nfei, { nfeiFlag: 'Yes', autoField_12: 'AAACI0645JFT001' }).patch.autoField_12,
    undefined,
  );
  const warnings = shipmentWarnings(
    { ...nfei, isReExport: true, tradeBenefit: 'ISFTA', containers: [{ containerNo: 'abcd1234567', sealNo: '99' }] },
    0,
    {},
  );
  assert.ok(warnings.some((line) => line.startsWith('NFEI:')));
  assert.ok(warnings.some((line) => line.startsWith('RE-EXPORT:')));
  assert.ok(warnings.some((line) => line.includes('trade benefit ISFTA')));
  assert.ok(warnings.some((line) => line.includes('ABCD1234567 (seal 99)')));
});

test('a rounding note of the reader is not shown, a real difference and an origin declaration are', async () => {
  const { shipmentWarnings, isRoundingNote, headerFromShipment } =
    await import('../../frontend/src/utils/exportShipmentRead.js');
  const rounding = 'ERX/26/DEC/0521: 74 x USD 49.955 works out to USD 3,696.67, while the invoice prints USD 3,696.66.';
  const real = 'INV/7: 2 x USD 10 works out to USD 20, while the invoice prints USD 25.';
  assert.equal(isRoundingNote(rounding), true);
  assert.equal(isRoundingNote(real), false);
  assert.equal(isRoundingNote('Net and gross weight are both printed as 37.00 kg; confirm the net weight.'), false);
  const shipment = {
    notes: [rounding, real],
    originDeclaration: 'Statement on origin, REX no INREX0288049306EC028 (EU GSP)',
    invoices: [
      { invoiceNo: 'INV/7', totalValue: 20, items: [{ qty: 2, unitPrice: 10, amount: 20, ritc: '90015000' }] },
    ],
  };
  const warnings = shipmentWarnings(shipment, 0, {});
  assert.equal(warnings.includes(rounding), false);
  assert.ok(warnings.includes(real));
  assert.ok(
    warnings.some((line) =>
      line.includes('declaration of preferential origin (Statement on origin, REX no INREX0288049306EC028'),
    ),
  );
  // a trade benefit code printed beside it already has its own line
  assert.equal(
    shipmentWarnings({ ...shipment, tradeBenefit: 'ISFTA' }, 0, {}).some((line) =>
      line.includes('declaration of preferential origin'),
    ),
    false,
  );
  assert.ok(headerFromShipment(shipment, {}).rows.some((row) => row.label === 'Origin declaration printed'));
});

test('a commission amount, a contract number and charges in their own currency', () => {
  const shipment = {
    invoices: [
      {
        currency: 'USD',
        commissionAmount: 200,
        contractNo: 'po-7781',
        freight: 100,
        freightCurrency: 'INR',
        items: [{}],
      },
    ],
  };
  const extras = invoiceExtras(shipment, 0, {});
  assert.deepEqual(
    [extras.commissionAmount, extras.commissionCurr, extras.commissionRate, extras.contractNo],
    ['200', 'USD', undefined, 'PO-7781'],
  );
  // a percentage wins when both are read
  assert.equal(
    invoiceExtras({ commissionPercent: 5.3, invoices: [{ currency: 'USD', commissionAmount: 200 }] }, 0, {})
      .commissionAmount,
    undefined,
  );
  assert.ok(shipmentWarnings(shipment, 0, {}).some((line) => line.startsWith('Freight 100 is printed in INR')));
});

test('the manufacturer of the papers and the GST rate of each item', () => {
  const shipment = {
    exporter: { name: 'Merchant Exports' },
    manufacturer: { name: 'Maker Industries', address: 'Plot 5, Faridabad', gstin: '06AAACM1234A1Z5' },
    igstStatus: 'P',
    invoices: [{ taxableValueInr: 2000, igstAmountInr: 230, items: [{ igstRate: 5 }, { igstRate: 18 }] }],
  };
  const items = itemsForJob({
    shipment,
    invoiceIndex: 0,
    items: [{ totalFc: '100' }, { totalFc: '100' }],
    schemes: [],
    rodteps: [],
    job: {},
  });
  assert.deepEqual(
    [items[0].manfDetails, items[0].manfProdName, items[0].manfProdCdType, items[0].manfProdCode],
    ['Y', 'MAKER INDUSTRIES', 'G', '06AAACM1234A1Z5'],
  );
  // 5% and 18% on Rs 1,000 each: 50 and 180, adding up to the paper's 230
  assert.deepEqual(
    items.map((one) => [one.igstRate, one.taxableValue, one.igstAmt]),
    [
      ['5', '1000.00', '50.00'],
      ['18', '1000.00', '180.00'],
    ],
  );
  // the exporter named as its own manufacturer is no other manufacturer
  assert.deepEqual(
    manufacturerOfPapers({ exporter: { name: 'Maker Industries.' }, manufacturer: { name: 'MAKER INDUSTRIES' } }),
    {},
  );
});

test('the drawback serial and the net weight of the papers go on the item', () => {
  const shipment = {
    invoices: [
      {
        items: [
          { desc: 'TUBE', drawbackSerial: '840999 b', netWeightKg: 14.355 },
          { desc: 'HOSE', drawbackSerial: '', netWeightKg: 0 },
        ],
      },
    ],
  };
  const [tube, hose] = itemsForJob({
    shipment,
    invoiceIndex: 0,
    items: [
      { desc: 'TUBE', qty: '15', unit: 'Nos', totalFc: '171.30' },
      { desc: 'HOSE', qty: '400', unit: 'Nos', totalFc: '2160' },
    ],
    schemes: [{ code: '19', desc: 'DRAWBACK' }],
    rodteps: [],
    job: {},
  });
  // the serial opens the Drawback row (useExportCalc), which takes the rates from the schedule
  assert.deepEqual([tube.dbkNo, tube.netWeightKg, tube.scheme], ['840999B', '14.355', '19 - DRAWBACK']);
  assert.deepEqual(['dbkNo' in hose, 'netWeightKg' in hose], [false, false]);
});

test('the district of the papers is found in the list of the state, by its present name too', () => {
  const haryana = [
    ['60', 'FARIDABAD'],
    ['62', 'GURUGRAM'],
    ['619', 'PALWAL'],
  ];
  assert.equal(districtCodeFor(haryana, 'Gurgaon', 'Plot no A-15 Infocity Sector-34'), '62');
  assert.equal(districtCodeFor(haryana, '', 'PLOT NO.39, SECTOR-68, IMT FARIDABAD'), '60');
  assert.equal(districtCodeFor(haryana, 'Rohtak', 'somewhere'), '');
  assert.equal(
    districtCodeFor(
      [
        ['255', 'IMPHAL EAST'],
        ['256', 'IMPHAL WEST'],
      ],
      'Imphal West',
    ),
    '256',
  );
  assert.equal(districtCodeFor(undefined, 'Gurgaon'), '');
});

test('the exporter of the real mail is found by the only address that carries its GSTIN (27-Dec-2026)', () => {
  // the Party Master has the Gurgaon unit under an old spelling and another PIN than the invoice prints
  const unit = (branchSrNo, address1, address2, city, pinCode, gstin) => ({
    partyId: 24729,
    partyName: 'VISION RX LAB PRIVATE LIMITED',
    taxId: '0288049306',
    branchSrNo,
    address1,
    address2,
    city,
    pinCode,
    gstin,
  });
  const options = [
    unit('1', 'P-4, KASBA INDUSTRIAL ESTATE', '', 'KOLKATA, WEST BENGAL', '700107', '19AABCG0673M1ZC'),
    unit('2', 'E-26, B/1 EXTENSION, MOHAN CO-OP', '', 'NEW DELHI', '110044', ''),
    unit('14', 'A 15, INFOCITY,', 'SECTOR 33-34,', 'GURGAON, HARYANA', '122201', '06AABCG0673M2ZI'),
  ];
  const printed = {
    name: 'Vision Rx Lab Pvt. Ltd.',
    iec: '0288049306',
    gstin: '06AABCG0673M2ZI',
    address: 'Plot no A-15 Infocity Sector-34 Gurugram',
    pinCode: '122001',
  };
  const match = matchExporter(options, printed);
  assert.equal(match.option.branchSrNo, '14');
  assert.equal(match.sure, true);
  assert.match(match.why, /the only address with this GSTIN/);
  // two addresses under the same GSTIN and nothing else to tell them apart: the operator chooses
  const twice = matchExporter(
    [...options, unit('15', 'B 7, UDYOG VIHAR', '', 'GURGAON', '122016', '06AABCG0673M2ZI')],
    { ...printed, address: 'Haryana', pinCode: '' },
  );
  assert.equal(twice.sure, false);
});

test('a long name is fitted on its line the way the office types it, and never cut inside a word', () => {
  assert.equal(nameInOneLine('Adam Fletcher / Avery Stephen C/O UPS'), 'ADAM FLETCHER/AVERY STEPHEN C/O UPS');
  assert.equal(nameInOneLine('Demo Buyer'), 'DEMO BUYER');
  assert.equal(
    nameInOneLine('International Motors Limited Liability Company of Illinois'),
    'INTERNATIONAL MOTORS LIMITED',
  );
  assert.equal(
    headerFromShipment({ consignee: { name: 'Adam Fletcher / Avery Stephen C/O UPS' } }, {}).patch.consigneeName,
    'ADAM FLETCHER/AVERY STEPHEN C/O UPS',
  );
});

test('the places of the SB Header are filled from the papers as on checklist 33300 (seen empty on 27-Dec-2026)', () => {
  const masters = {
    countries: [
      { code: 'GB', name: 'UNITED KINGDOM' },
      { code: 'FR', name: 'FRANCE' },
      { code: 'US', name: 'UNITED STATES OF AMERICA' },
    ],
    customsPorts: [
      { portCode: 'INDEL4', portName: 'DELHI AIR CARGO ACC' },
      { portCode: 'INBOM4', portName: 'MUMBAI AIR CARGO' },
    ],
    // as the live lists have them (27-Dec-2026): seven airports under LONDON, one of them the city code
    foreignPorts: [
      { portCode: 'GBLHR', portName: 'LONDON - LONDON HEATHROW', countryCode: 'GB', category: 'AIR' },
      { portCode: 'GBLGW', portName: 'LONDON - GATWICK AIRPORT', countryCode: 'GB', category: 'AIR' },
      { portCode: 'GBLON', portName: 'LONDON - ALL AIRPORTS (CITY CODE)', countryCode: 'GB', category: 'AIR' },
      { portCode: 'GBLCT', portName: 'LONDON CITY AIRPORT', countryCode: 'GB', category: 'PORT' },
      { portCode: 'GBLTP', portName: 'LONDON THAMESPORT', countryCode: 'GB', category: 'PORT' },
      { portCode: 'CAYXU', portName: 'LONDON - LONDON AIRPORT', countryCode: 'CA', category: 'AIR' },
      { portCode: 'FRLYN', portName: 'LYON - LYON-BRON AIRPORT', countryCode: 'FR', category: 'AIR' },
      { portCode: 'FRLYS', portName: 'LYON-SATOLAS APT', countryCode: 'FR', category: 'PORT' },
      { portCode: 'FRLIO', portName: 'LYON', countryCode: 'FR', category: 'PORT' },
    ],
  };
  const shipment = {
    consignee: {
      name: 'Adam Fletcher / Avery Stephen C/O UPS',
      address: 'Lower Farm Road, Northampton - NN3 6XF, United Kingdom',
      country: 'United Kingdom',
    },
    portOfLoading: 'IGI Airport, New Delhi',
    portOfDischarge: 'London',
    finalDestination: 'Northampton, UK',
    destinationCountry: 'United Kingdom',
    shipmentMode: 'AIR',
  };
  const { patch, rows } = headerFromShipment(shipment, {}, masters);
  assert.deepEqual(
    [patch.customsPortCode, patch.customsPortName, patch.shipmentMode, patch.natureOfCargo],
    ['INDEL4', 'DELHI AIR CARGO ACC', 'AIR', 'P'],
  );
  assert.deepEqual(
    [patch.consigneeAddress1, patch.consigneeAddress2, patch.consigneeCountry, patch.consigneeCountryCode],
    ['LOWER FARM ROAD', 'NORTHAMPTON - NN3 6XF', 'UNITED KINGDOM', 'GB'],
  );
  assert.deepEqual(
    [patch.destCountryName, patch.destCountryCode, patch.destPortName, patch.destPortCode],
    ['UNITED KINGDOM', 'GB', 'LONDON - ALL AIRPORTS (CITY CODE)', 'GBLON'],
  );
  assert.match(
    rows.find((row) => row.label === 'Destination / discharge port').value,
    /^GBLON - LONDON - ALL AIRPORTS \(CITY CODE\) \(for "London"\)$/,
  );
  // Lyon has an airport in each list (LYN and LYS): nothing is chosen, the operator does
  const lyon = headerFromShipment({ ...shipment, portOfDischarge: 'Lyon', destinationCountry: 'France' }, {}, masters);
  assert.equal(lyon.patch.destPortCode, undefined);
  assert.equal(lyon.rows.find((row) => row.label === 'Port of discharge').value, 'Lyon - choose it on the SB Header');
  // by sea the port is the one whose name is exactly the name read
  assert.equal(
    headerFromShipment(
      {
        ...shipment,
        shipmentMode: 'SEA',
        portOfLoading: 'Nhava Sheva',
        portOfDischarge: 'Lyon',
        destinationCountry: 'France',
      },
      {},
      masters,
    ).patch.destPortCode,
    'FRLIO',
  );
  assert.equal(rows.find((row) => row.label === 'Location (Port)').state, 'put');
  // boxes the operator already filled are kept, and a port that several airports share is left to choose
  const kept = headerFromShipment(
    { ...shipment, portOfDischarge: 'Paris', destinationCountry: 'France' },
    { customsPortCode: 'INBOM4', consigneeAddress1: 'TYPED' },
    masters,
  );
  assert.deepEqual(
    [kept.patch.customsPortCode, kept.patch.consigneeAddress1, kept.patch.destPortCode, kept.patch.destCountryCode],
    [undefined, undefined, undefined, 'FR'],
  );
  assert.match(kept.rows.find((row) => row.label === 'Port of discharge').value, /^Paris - choose it/);
});

test('countries, the Delhi air cargo location and foreign ports are found only when they are certain', () => {
  const countries = [
    { code: 'GB', name: 'UNITED KINGDOM' },
    { code: 'US', name: 'UNITED STATES OF AMERICA' },
    { code: 'AE', name: 'UNITED ARAB EMIRATES' },
  ];
  assert.deepEqual(
    ['UK', 'u.k.', 'USA', 'United States', 'GB', 'UAE', 'Atlantis', ''].map((name) => countryOf(countries, name)?.code),
    ['GB', 'GB', 'US', 'US', 'GB', 'AE', undefined, undefined],
  );
  const ours = [{ portCode: 'INDEL4', portName: 'DELHI AIR CARGO' }];
  assert.equal(
    customsLocationOf({ portOfLoading: '', shipmentMode: '' }, { shipmentMode: 'AIR' }, ours).portCode,
    'INDEL4',
  );
  assert.equal(customsLocationOf({ portOfLoading: 'Any Indian Airport' }, {}, ours), null);
  assert.equal(customsLocationOf({ portOfLoading: 'Nhava Sheva', shipmentMode: 'SEA' }, {}, ours), null);
  assert.equal(customsLocationOf({ portOfLoading: 'ICD Tughlakabad, New Delhi', shipmentMode: 'SEA' }, {}, ours), null);
  assert.equal(customsLocationOf({ portOfLoading: 'IGI Airport' }, { customsPortCode: 'INBOM4' }, ours), null);
  const lyon = [
    { portCode: 'FRLYS', portName: 'Lyon - Saint Exupery', countryCode: 'FR', category: 'AIR' },
    { portCode: 'FRLYN', portName: 'Lyon - Bron', countryCode: 'FR', category: 'AIR' },
  ];
  assert.equal(foreignPortOf(lyon, 'Lyon', 'FR'), null);
  assert.equal(foreignPortOf(lyon.slice(0, 1), 'Lyon', 'FR').portCode, 'FRLYS');
  assert.equal(foreignPortOf(lyon, '', 'FR'), null);
  // a town that only begins like the city is not the city
  assert.equal(
    foreignPortOf(
      [{ portCode: 'FRLYO', portName: 'LYONS LA FORET APT', countryCode: 'FR', category: 'PORT' }],
      'Lyon',
      'FR',
    ),
    null,
  );
});

test('the kind of package of the papers becomes the package code of the Shipping Bill', () => {
  assert.deepEqual(
    ['02 Cardboard Box', 'Cartons', 'Wooden Crate', 'Pallets', 'Wooden pallet boxes', 'Loose', ''].map(packageCodeOf),
    ['BOX', 'CTN', 'CRT', 'PLT', 'PLT', 'PKG', ''],
  );
  assert.equal(headerFromShipment({ packages: 2, packageKind: 'Cardboard Box' }, {}).patch.pkgsUnit, 'BOX');
  assert.equal(headerFromShipment({ packageKind: 'Cardboard Box' }, { pkgsUnit: 'CTN' }).patch.pkgsUnit, undefined);
});

// What 15 jobs read on 27-Dec-2026 showed against their iCAFFE checklists.
test("papers that claim RoDTEP but give no wording for the marks get the office's own line", () => {
  const RODTEP_LINE = 'WE INTEND TO CLAIM REWARDS UNDER REMISSION ON DUTY OR TAXES ON EXPORT PRODUCTS (RODTEP)';
  assert.equal(officeMarksFor({ claims: { rodtep: true } }), RODTEP_LINE);
  assert.equal(officeMarksFor({ claims: { rodtep: true }, marks: 'Incentive/Refund will be claimed' }), '');
  assert.equal(officeMarksFor({ claims: { drawback: true } }), '');
  assert.match(officeMarksFor({ claims: { rodtep: true, rosctl: true } }), /\(RODTEP\), WE INTEND .*\(ROSCTL\)$/);
  // on the job: the client's own words when there are some, else the office's line - and the window says so
  assert.equal(headerFromShipment({ claims: { rodtep: true } }, {}).patch.autoField_16, RODTEP_LINE);
  assert.equal(
    headerFromShipment({ claims: { rodtep: true }, marks: 'We intend to claim RoDTEP benefits' }, {}).patch
      .autoField_16,
    'WE INTEND TO CLAIM RODTEP BENEFITS',
  );
  assert.equal(
    headerFromShipment({ claims: { rodtep: true } }, { autoField_16: 'TYPED BY HAND' }).patch.autoField_16,
    undefined,
  );
  const said = (shipment) => shipmentWarnings(shipment).filter((line) => line.startsWith('Marks & Numbers'));
  const papers = {
    claims: { rodtep: true },
    invoices: [{ invoiceNo: '1', items: [{ desc: 'TOOLS', ritc: '82075000', qty: 1 }] }],
  };
  assert.equal(said(papers).length, 1);
  assert.match(said(papers)[0], /the office's RoDTEP line is put/);
  assert.deepEqual(said({ ...papers, marks: 'Incentive/Refund will be claimed' }), []);
});

test("words the client wants after the consignee's name open the address, not the name or the marks", () => {
  const consignee = {
    name: 'Nika Optics Gmbh',
    afterName: "Subsidiary of Holding Company's Holding Company",
    address: 'Auf dem Meer 1, 56333 Winningen, Germany',
    country: 'Germany',
  };
  const { patch } = headerFromShipment({ consignee }, {});
  const address = [
    patch.consigneeAddress1,
    patch.consigneeAddress2,
    patch.consigneeAddress3,
    patch.consigneeAddress4,
  ].join(' | ');
  assert.equal(patch.consigneeName, 'NIKA OPTICS GMBH');
  assert.match(address, /^SUBSIDIARY OF HOLDING COMPANY'S/);
  assert.match(address, /HOLDING COMPANY.*AUF DEM MEER 1.*56333 WINNINGEN/);
  // said once in the mail, it stays with the invoice that names the same consignee without it
  const twoInvoices = {
    consignee,
    invoices: [
      {
        invoiceNo: 'A/1',
        consignee: { name: 'NIKA OPTICS GMBH', address: 'Auf dem Meer 1, 56333 Winningen', country: 'Germany' },
      },
      { invoiceNo: 'A/2', consignee: { name: 'Another Buyer Ltd', address: '1 High Street, London', country: 'UK' } },
    ],
  };
  assert.equal(shipmentOfInvoice(twoInvoices, 0).consignee.afterName, consignee.afterName);
  assert.equal(shipmentOfInvoice(twoInvoices, 1).consignee.afterName, undefined);
});

test('one scheme for every item of the invoice: what the papers settle, or what the operator chooses in the Read window', () => {
  const item = (more) => ({ desc: 'GASKET', ritc: '84841010', qty: 1, unit: 'PCS', unitPrice: 1, amount: 1, ...more });
  const papers = (more, items) => ({ ...more, invoices: [{ invoiceNo: 'GST/1', items }] });
  // the box starts from the papers: 21 for an EOU, 19 when every item has a drawback serial, empty otherwise
  assert.equal(settledSchemeCode(papers({ isEou: true }, [item(), item()])), '21');
  assert.equal(
    settledSchemeCode(papers({}, [item({ drawbackSerial: '8484B' }), item({ drawbackSerial: '401699B' })])),
    '19',
  );
  assert.equal(settledSchemeCode(papers({}, [item({ drawbackSerial: '8484B' }), item()])), '');
  assert.equal(settledSchemeCode(papers({}, [item(), item()])), '');
  // chosen for all: every item gets it, also the one the papers settled otherwise, with the name of the scheme master
  const shipment = papers({}, [item({ drawbackSerial: '8484B' }), item(), item()]);
  const rows = [
    { desc: 'A', ritc: '84841010' },
    { desc: 'B', ritc: '84841010' },
    { desc: 'C', ritc: '84841010' },
  ];
  const schemes = [
    { code: '19', desc: 'DRAWBACK' },
    { code: '60', desc: 'DRAWBACK AND ROSCTL' },
  ];
  const all = itemsForJob({ shipment, items: rows, schemes, rodteps: [], job: {}, schemeForAll: '60' });
  assert.deepEqual(
    all.map((row) => row.scheme),
    ['60 - DRAWBACK AND ROSCTL', '60 - DRAWBACK AND ROSCTL', '60 - DRAWBACK AND ROSCTL'],
  );
  // left empty: each item keeps what the papers settle for it
  const asRead = itemsForJob({ shipment, items: rows, schemes, rodteps: [], job: {} });
  assert.deepEqual(
    asRead.map((row) => row.scheme),
    ['19 - DRAWBACK', undefined, undefined],
  );
  // the window says what will happen
  const said = (choice) => shipmentWarnings(shipment, 0, {}, choice).filter((line) => /scheme/i.test(line));
  assert.deepEqual(said({ schemeForAll: '60' }), [
    'Scheme 60 is put on every item of this invoice, as chosen here. Change single items on the Items tab (Change Scheme/RITC Code).',
  ]);
  assert.deepEqual(said({}), [
    'The papers do not settle the scheme code - choose it above (Scheme for all items) or on the Items tab.',
  ]);
  // a choice that is what the papers say anyway keeps the papers' own line
  assert.deepEqual(
    shipmentWarnings(papers({ isEou: true }, [item()]), 0, {}, { schemeForAll: '21' }).filter((line) =>
      /scheme/i.test(line),
    ),
    ['The papers say 100% EOU - scheme 21 is put on the items.'],
  );
});

test('IGST Status the papers do not settle: LUT for a registered exporter, NA for one with no GSTIN, and the window says so', () => {
  const papers = (more = {}) => ({ invoices: [{ invoiceNo: '78', items: [{ desc: 'BOTTLE' }] }], ...more });
  const LUT = 'Export Under Bond (LUT)';
  const NA = 'Not Applicable (NA)';
  // the GSTIN of the papers, or the one already on the job
  assert.equal(itemExtras(papers({ exporter: { gstin: '07AAACD1234A1Z3' } })).igstPayStatus, LUT);
  assert.equal(itemExtras(papers(), 0, { shipperGstin: '07aaacd1234a1z3' }).igstPayStatus, LUT);
  assert.equal(itemExtras(papers({ exporter: { gstin: 'NA' } }), 0, { shipperGstin: '' }).igstPayStatus, NA);
  // what the papers say or charge still wins
  assert.equal(
    itemExtras(papers({ igstStatus: 'P' }), 0, { shipperGstin: '07AAACD1234A1Z3' }).igstPayStatus,
    'Export Against Payment (P)',
  );
  assert.equal(
    itemExtras({ invoices: [{ igstAmountInr: 50 }] }, 0, { shipperGstin: '07AAACD1234A1Z3' }).igstPayStatus,
    'Export Against Payment (P)',
  );
  // it reaches every item put in the job
  const rows = itemsForJob({
    shipment: papers(),
    items: [{ desc: 'A' }, { desc: 'B' }],
    schemes: [],
    rodteps: [],
    job: { shipperGstin: '07AAACD1234A1Z3' },
  });
  assert.deepEqual(
    rows.map((row) => row.igstPayStatus),
    [LUT, LUT],
  );
  // and the Read window says what was put and why; papers that settle it get no such line
  const said = (shipment, job) => shipmentWarnings(shipment, 0, job).filter((line) => /^IGST Status/.test(line));
  assert.deepEqual(said(papers(), { shipperGstin: '07AAACD1234A1Z3' }), [
    'IGST Status is not said on the papers and the invoice charges no IGST - Export Under Bond (LUT) is put on the items. Change it on the Items tab if the exporter has no LUT and pays IGST.',
  ]);
  assert.deepEqual(said(papers(), {}), [
    'IGST Status is not said on the papers and the exporter has no GSTIN - Not Applicable (NA) is put on the items. Change it on the Items tab if that is not so.',
  ]);
  assert.deepEqual(said(papers({ igstStatus: 'LUT' }), {}), []);
});

test('the district of origin: the exporter branch of the Party Master first, else what the AI read - never a word of the address', () => {
  const delhi = [
    ['77', 'CENTRAL'],
    ['79', 'NEW DELHI'],
    ['83', 'SOUTH'],
    ['670', 'South East'],
    ['85', 'WEST'],
  ];
  // set on the branch: that one, whatever the papers say
  assert.deepEqual(districtOfOrigin({ districts: delhi, branchDistrictCode: '670', readDistrict: 'New Delhi' }), {
    code: '670',
    name: 'South East',
    from: 'branch',
  });
  // not set: the district the AI names, to be checked
  assert.deepEqual(districtOfOrigin({ districts: delhi, branchDistrictCode: '', readDistrict: 'South East Delhi' }), {
    code: '670',
    name: 'South East',
    from: 'read',
  });
  assert.deepEqual(districtOfOrigin({ districts: delhi, readDistrict: 'South Delhi' }), {
    code: '83',
    name: 'SOUTH',
    from: 'read',
  });
  // a branch district of another state does not count, and nothing read is nothing put
  assert.deepEqual(districtOfOrigin({ districts: delhi, branchDistrictCode: '62', readDistrict: '' }), {
    code: '',
    name: '',
    from: '',
  });
  assert.deepEqual(districtOfOrigin({ districts: delhi, readDistrict: 'Rohtak' }), { code: '', name: '', from: '' });
  assert.deepEqual(districtOfOrigin({}), { code: '', name: '', from: '' });
});

test('a new item starts with the district of the exporter branch, and a district already chosen stays', () => {
  const delhi = [
    ['77', 'CENTRAL'],
    ['670', 'South East'],
  ];
  assert.equal(withBranchDistrict({ stateCode: '07', districtCode: '' }, '670', delhi).districtCode, '670');
  assert.equal(withBranchDistrict({ stateCode: '07', districtCode: '77' }, '670', delhi).districtCode, '77');
  // the branch lies in another state than the item, the item has no state yet, or the branch has no district
  assert.equal(withBranchDistrict({ stateCode: '06', districtCode: '' }, '670', [['62', 'GURUGRAM']]).districtCode, '');
  assert.equal(withBranchDistrict({ stateCode: '', districtCode: '' }, '670', delhi).districtCode, '');
  assert.equal(withBranchDistrict({ stateCode: '07', districtCode: '' }, '', delhi).districtCode, '');
});

test('the Read window lists the charges of the invoice as they go on the Invoices tab (invoice 2800008669, 2-Jan-2027)', () => {
  const shown = (read, onJob) => invoiceChargeRows(read, onJob).map((row) => [row.label, row.value, row.state]);
  // DDP with freight and insurance printed: a CIF invoice, both put, 5.3% commission of the invoice value
  assert.deepEqual(
    shown(
      { incoterm: 'DDP', currency: 'USD', freight: 24.154, insurance: 0.0631 },
      {
        currency: 'USD',
        contractType: 'CIF',
        freightAmount: '24.154',
        freightCurr: 'USD',
        insuranceAmount: '0.0631',
        insuranceCurr: 'USD',
        commissionRate: '5.3',
        commType: 'CIF',
      },
    ),
    [
      ['Nature of contract', 'CIF (the papers say DDP)', 'put'],
      ['Freight', 'USD 24.154', 'put'],
      ['Insurance', 'USD 0.0631', 'put'],
      ['Commission', '5.3 % of the invoice value', 'put'],
    ],
  );
  // a delivered price whose freight the reading did not bring: the list says so instead of showing nothing
  assert.deepEqual(shown({ incoterm: 'DDP', currency: 'USD' }, { currency: 'USD', contractType: 'CF' }), [
    ['Nature of contract', 'CF (the papers say DDP)', 'put'],
    ['Freight', 'Not printed on the papers - type it on the Invoices tab', 'show'],
  ]);
  // a FOB invoice takes no freight, printed or not; a commission amount, packing and a deduction are listed
  assert.deepEqual(
    shown(
      { incoterm: 'FOB', currency: 'EUR', freight: 130, freightCurrency: 'INR' },
      {
        currency: 'EUR',
        contractType: 'FOB',
        commissionAmount: '200',
        commissionCurr: 'EUR',
        packingAmount: '82',
        packingCurr: 'EUR',
        otherAmount: '205',
        otherCurr: 'EUR',
      },
    ),
    [
      ['Nature of contract', 'FOB', 'put'],
      ['Freight', 'INR 130 is printed, but a FOB invoice takes no freight - not put', 'show'],
      ['Commission', 'EUR 200', 'put'],
      ['Packing & misc', 'EUR 82', 'put'],
      ['Other deductions', 'EUR 205', 'put'],
    ],
  );
  assert.deepEqual(
    shown(
      { incoterm: 'FOB', currency: 'USD' },
      { currency: 'USD', contractType: 'FOB', commissionRate: '2', commType: 'FOB' },
    ),
    [
      ['Nature of contract', 'FOB', 'put'],
      ['Commission', '2 % of the FOB', 'put'],
    ],
  );
  assert.deepEqual(invoiceChargeRows(undefined, undefined), []);
});
