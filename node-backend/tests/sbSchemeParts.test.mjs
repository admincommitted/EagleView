// The server's copy of the Rotation / EOU Detail / Job Work checks (src/utils/customs/sbSchemeParts.js) against the
// rules of the Export screen (frontend/src/utils/exportSchemeParts.js), and their place in the Shipping Bill checks.
// Run: node tests/sbSchemeParts.test.mjs
import assert from 'node:assert/strict';
import { schemePartProblems, unitCodesOf } from '../src/utils/customs/sbSchemeParts.js';
import {
  schemePartProblems as screenProblems,
  unitCodesOf as screenUnitCodes,
} from '../../frontend/src/utils/exportSchemeParts.js';
import { validateIcegateJson } from '../src/utils/customs/icegateValidate.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};

const items = [
  { invSr: 1, itemSr: 1, jobWorkNotificationNo: '32/97' },
  { invSr: 1, itemSr: 2 },
  { invSr: 2, itemSr: 1 },
];
const eou = {
  invSr: 1,
  itemSr: 2,
  iecCode: 'AAACM1234F',
  branchSrNo: '2',
  examDate: '2026-12-09',
  examinerName: 'R K SHARMA',
  examinerDesig: 'INSPECTOR',
  supervisorName: 'S P VERMA',
  supervisorDesig: 'SUPDT',
  commissionerate: 'NOIDA',
  division: 'DIV II',
  range: 'RANGE 5',
  sealNo: 'OTS 44',
  itemValueVerified: 'Y',
  sample: 'N',
};
const jw = {
  invSr: 1,
  itemSr: 1,
  beNo: '7654321',
  beDate: '2026-06-15',
  beInvSr: '1',
  actualInvoice: 'IMP/1',
  itemSrInInv: '3',
  port: '',
  unit: 'KGS',
  qty: '',
  freight: '',
  insurance: '',
};
const codes = unitCodesOf([
  { uqcCode: 'KGS' },
  { uqcCode: 'nos' },
  { uqcCode: 'MTR', isActive: false },
  { code: 'LTR' },
  null,
]);

// ---- what the server says
check(
  'a job without these parts, or with all three filled, has no problem',
  [
    schemePartProblems({}, { items, unitCodes: codes }),
    schemePartProblems(null),
    schemePartProblems(
      { rotationNo: '44', rotationDate: '2026-12-11', eouRows: [eou], jobWorkRows: JSON.stringify([jw]) },
      { items, unitCodes: codes },
    ),
  ],
  [[], [], []],
);
check(
  'each problem is said with its place, in the order Rotation, EOU Detail, Job Work',
  schemePartProblems(
    {
      rotationNo: '44',
      eouRows: [
        { ...eou, range: ' ' },
        { invSr: 7, itemSr: 7, sealNo: 'S 1' },
      ],
      jobWorkRows: [
        { ...jw, beDate: '' },
        { ...jw, invSr: 1, itemSr: 2, notificationNo: '50/2000', unit: 'KGM' },
        { ...jw, invSr: 2, itemSr: 1 },
        { ...jw, invSr: 7, itemSr: 7, notificationNo: '1/2' },
      ],
    },
    { items, unitCodes: codes },
  ),
  [
    'Other Details: Please Enter Rotation Date with Rotation No',
    'EOU Detail, Inv 1 Item 2: Enter Range.',
    'EOU Detail, Inv 7 Item 7: Error while saving data. Please Update Item.',
    'Job Work, Inv 1 Item 1: Enter BE Date.',
    'Job Work, Inv 1 Item 2: Enter valid Unit Code',
    'Job Work, Inv 2 Item 1: Enter Notification No.',
    'Job Work, Inv 7 Item 7: Error while saving data. Please Update Item.',
  ],
);
check(
  'the unit codes in use; a master with no codes leaves the plain rule',
  [
    [...codes].sort(),
    schemePartProblems({ jobWorkRows: [{ ...jw, unit: 'KGM' }] }, { items, unitCodes: unitCodesOf([]) }),
    schemePartProblems({ jobWorkRows: [{ ...jw, unit: 'K1' }] }, { items }),
  ],
  [['KGS', 'LTR', 'NOS'], [], ['Job Work, Inv 1 Item 1: Enter valid Unit Code']],
);
check(
  'rows that are not rows do not break the check',
  schemePartProblems(
    { eouRows: [null, 5, 'x', { ...eou, sealNo: '' }], jobWorkRows: '[null,{"invSr":1,"itemSr":1,"beNo":"9"}]' },
    { items },
  ),
  ['EOU Detail, Inv 1 Item 2: Enter Seal NO.', 'Job Work, Inv 1 Item 1: Enter BE Date.'],
);

// ---- STR Detail: an item with STR = Y needs a row, and every row its item code
const strItems = [
  { invSr: 1, itemSr: 1, str: 'Y', strRows: [{ itemCode: 'S101', description: 'PORT SERVICE' }] },
  { invSr: 1, itemSr: 2, str: 'Y', strRows: [{ itemCode: 'S101' }, { description: 'TRANSPORT', rate: '2' }] },
  { invSr: 2, itemSr: 1, str: 'Y', strRows: [{}] },
  { invSr: 2, itemSr: 2, str: 'N', strRows: [{ description: 'LEFT FROM BEFORE' }] },
  { invSr: 2, itemSr: 3 },
];
check(
  'STR Detail is said after Job Work, for the items with STR = Y only',
  [schemePartProblems({}, { items: strItems }), screenProblems({}, { items: strItems })],
  [
    [
      'STR Detail, Inv 1 Item 2: Enter Item Code as per STR Directory.',
      'STR Detail, Inv 2 Item 1: Enter Item Code as per STR Directory.',
    ],
    [
      'STR Detail, Inv 1 Item 2: Enter Item Code as per STR Directory.',
      'STR Detail, Inv 2 Item 1: Enter Item Code as per STR Directory.',
    ],
  ],
);

// ---- the same jobs through the screen's rules: a few hand-made ones, then many made by chance (the same every run)
let seed = 20261214;
const chance = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const oneOf = (list) => list[Math.floor(chance() * list.length)];
const maybe = (box, values) => (chance() < 0.7 ? { [box]: oneOf(values) } : {});
const place = () => ({
  ...(chance() < 0.9 ? { invSr: oneOf([1, '1', 2, 3]) } : {}),
  ...(chance() < 0.9 ? { itemSr: oneOf([1, '1', 2, '2', 9]) } : {}),
});
const madeEouRow = () => ({
  ...place(),
  ...maybe('iecCode', ['AAACM1234F', '', ' ']),
  ...maybe('branchSrNo', ['2', '0', '']),
  ...maybe('examDate', ['2026-12-09', '']),
  ...maybe('examinerName', ['R K', '']),
  ...maybe('examinerDesig', ['INSP', '']),
  ...maybe('supervisorName', ['S P', '']),
  ...maybe('supervisorDesig', ['SUPDT', '']),
  ...maybe('commissionerate', ['ALWAR', '']),
  ...maybe('division', ['DIV', '']),
  ...maybe('range', ['R5', '']),
  ...maybe('sealNo', ['OTS', '']),
  ...maybe('itemValueVerified', ['Y', 'n', 'X', '']),
  ...maybe('sample', ['N', 'y', 'Q', '']),
});
const madeJobWorkRow = () => ({
  ...place(),
  ...maybe('notificationNo', ['50/2000', '', ' ']),
  ...maybe('beNo', ['7654321', '0', '', 7]),
  ...maybe('beDate', ['2026-06-15', '']),
  ...maybe('beInvSr', ['1', '0', '']),
  ...maybe('actualInvoice', ['IMP/1', ' ', '']),
  ...maybe('itemSrInInv', ['3', '0', '']),
  ...maybe('port', ['INDEL4', '']),
  ...maybe('unit', ['KGS', 'kgs', 'KGM', 'MTR', 'K1', 'KILO', '']),
  ...maybe('qty', ['1.5', '']),
  ...maybe('freight', ['9', '']),
  ...maybe('insurance', ['2', '']),
});
const listOf = (make) => {
  const rows = Array.from({ length: Math.floor(chance() * 5) }, make);
  return oneOf([rows, rows, JSON.stringify(rows), undefined, 'oops']);
};
const madeItems = () =>
  Array.from({ length: Math.floor(chance() * 4) }, () => ({
    ...place(),
    ...maybe('jobWorkNotificationNo', ['32/97', '']),
    ...maybe('scheme', ['19 - DRAWBACK', '00', '98', '60 - DRAWBACK + ROSCTL', '03', ' ', '']),
    ...maybe('rodtep', ['Y', 'N', 'y', '']),
    ...maybe('str', ['Y', 'N', 'y', '']),
    ...maybe('strRows', [
      [{ itemCode: 'S101' }],
      [{ itemCode: 'S101' }, { description: 'PORT SERVICE', rate: '2' }],
      [{}, null],
      '[{"itemCode":"S7"}]',
      [],
      'oops',
    ]),
  }));
const madeJob = () => ({
  ...maybe('rotationNo', ['44', '', ' ']),
  ...maybe('rotationDate', ['2026-12-11', '']),
  ...maybe('exBondJob', ['Y', 'N', true, false, '']),
  eouRows: listOf(madeEouRow),
  jobWorkRows: listOf(madeJobWorkRow),
});
const optionSets = () => [
  {},
  { unitCodes: codes },
  { items: madeItems() },
  { items: madeItems(), unitCodes: codes },
  { items: madeItems(), unitCodes: ['KGS', 'NOS'] },
  { items: [], unitCodes: new Set() },
];

let compared = 0;
let withProblems = 0;
for (let round = 0; round < 1500; round += 1) {
  const job = madeJob();
  for (const options of optionSets()) {
    const fromServer = schemePartProblems(job, options);
    assert.deepEqual(
      fromServer,
      screenProblems(job, options),
      'the server and the screen differ for ' +
        JSON.stringify({ job, options: { ...options, unitCodes: options.unitCodes && [...options.unitCodes] } }),
    );
    compared += 1;
    if (fromServer.length) withProblems += 1;
  }
}
passed += 1;
check(
  'enough of the jobs made by chance had something wrong, and enough had nothing',
  [compared, withProblems > 2000, compared - withProblems > 1000],
  [9000, true, true],
);
check(
  'both read the UQC master the same way',
  [
    ...screenUnitCodes([
      { uqcCode: 'KGS' },
      { uqcCode: 'nos' },
      { uqcCode: 'MTR', isActive: false },
      { code: 'LTR' },
      null,
    ]),
  ].sort(),
  [...codes].sort(),
);

// ---- in the Shipping Bill checks
// a file with nothing but its header row: enough for the checks to run to their end
const file = { headerField: {}, master: { sbModel: [{}] } };
const said = (options) =>
  validateIcegateJson('SB', file, options).errors.filter((line) => /^(Other Details|EOU Detail|Job Work)\b/.test(line));
const half = {
  rotationDate: '2026-12-11',
  eouRows: [{ invSr: 1, itemSr: 1, sealNo: 'OTS 44' }],
  jobWorkRows: [{ ...jw, unit: 'KGM' }],
};
check(
  'the Shipping Bill checks refuse the job for them',
  said({ schemeParts: { job: half, items, unitCodes: codes } }),
  [
    'Other Details: Please Enter Rotation No with Rotation Date',
    'EOU Detail, Inv 1 Item 1: Enter Examination Date.',
    'Job Work, Inv 1 Item 1: Enter valid Unit Code',
  ],
);
check(
  'a complete job, and a check asked without the job, add nothing',
  [said({ schemeParts: { job: { eouRows: [eou], jobWorkRows: [jw] }, items, unitCodes: codes } }), said({}), said()],
  [[], [], []],
);
check(
  'with them the Shipping Bill is not ok to send',
  validateIcegateJson('SB', file, { schemeParts: { job: half, items } }).ok,
  false,
);

console.log(
  'SB scheme parts on the server: ' +
    passed +
    ' checks pass (' +
    compared +
    ' jobs compared with the screen rules, ' +
    withProblems +
    ' of them with a problem)',
);
