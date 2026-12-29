import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adCodeChangeMessage,
  adCodeForExporter,
  addressInTwoLines,
  addressLostMessage,
  onlyAdCode,
  branchAddressText,
  branchLabel,
  branchRegistration,
  branchSelectOptions,
  stateOfExporter,
  stateOfGstin,
  withStateOfOrigin,
  repeatedBranches,
  repeatedBranchMessage,
  rowsWithWords,
} from '../../frontend/src/utils/partyBranch.js';

const manesar = {
  branchSrNo: '2',
  branchName: 'DEFAULT',
  address1: 'PLOT NO.154 N, SECTOR-7,',
  address2: 'PHASE-2 ,, IMT MANESAR',
  city: 'GURGAON',
  state: 'HARYANA',
  pinCode: '122050',
  regNo: '06AAACI1234A1Z5',
};

test('a branch named DEFAULT shows its Sr No, address and GSTIN', () => {
  assert.equal(
    branchLabel(manesar),
    '2 - PLOT NO.154 N, SECTOR-7, PHASE-2, IMT MANESAR, GURGAON, HARYANA, 122050 (06AAACI1234A1Z5)',
  );
});

test('a real branch name is kept before the address', () => {
  assert.equal(branchLabel({ branchSrNo: '1', branchName: 'PUNE', address1: 'GUT NO 5' }), '1 - PUNE: GUT NO 5');
});

test('city, state and PIN already in the street are not repeated', () => {
  assert.equal(
    branchAddressText({
      address1: '142, INDRA MARKET',
      address2: 'MANDI, DELHI - 110007',
      city: 'DELHI',
      state: 'Delhi',
      pinCode: '110007',
    }),
    '142, INDRA MARKET, MANDI, DELHI - 110007',
  );
  assert.equal(branchAddressText({ address1: 'NEW DELHIPUR ROAD', city: 'DELHI' }), 'NEW DELHIPUR ROAD, DELHI');
});

test('GSTIN or PAN is told from the number, with or without a type in the master', () => {
  assert.deepEqual(branchRegistration({ regNo: '06aaaci1234a1z5' }), { number: '06AAACI1234A1Z5', code: 'G' });
  assert.deepEqual(branchRegistration({ gstin: '06AAACI1234A1Z5', ctxType: 'GSTIN' }), {
    number: '06AAACI1234A1Z5',
    code: 'G',
  });
  assert.deepEqual(branchRegistration({ regNo: 'AAACI1234A', ctxType: 'GSTIN' }), { number: 'AAACI1234A', code: 'P' });
  assert.deepEqual(branchRegistration({ regNo: '0717UNO00157UNO', ctxType: 'GST DIPLOMAT' }), {
    number: '0717UNO00157UNO',
    code: 'D',
  });
  assert.deepEqual(branchRegistration({ regNo: '906457742092', ctxType: 'AADHAR' }), {
    number: '906457742092',
    code: 'A',
  });
});

test('a branch without a number goes with the PAN of its party, else with nothing', () => {
  assert.deepEqual(branchRegistration({ regNo: '' }, { panNumber: 'AAACI1234A' }), { number: 'AAACI1234A', code: 'P' });
  assert.deepEqual(branchRegistration({ regNo: null }, { taxId: 'AAACI1234A' }), { number: 'AAACI1234A', code: 'P' });
  assert.deepEqual(branchRegistration({}, { taxId: '0588012345' }), { number: '', code: '' });
  assert.deepEqual(branchRegistration({ regNo: '111111' }, { panNumber: 'AAACI1234A' }), {
    number: '111111',
    code: '',
  });
});

test('the state of a GSTIN comes from its first two digits', () => {
  const states = [
    { stateName: 'DELHI', taxCode: '07' },
    { stateName: 'HARYANA', taxCode: '6' },
  ];
  assert.equal(stateOfGstin(states, '06AAACI1234A1Z5').stateName, 'HARYANA');
  assert.equal(stateOfGstin(states, 'AAACI1234A'), undefined);
});

test('the exporter state is read from its State box, else from its GSTIN', () => {
  const states = [
    { stateName: 'ARKANSAS', stateCode: 'HR', taxCode: '-' },
    { stateName: 'HARYANA', stateCode: 'HR', taxCode: '06' },
    { stateName: 'DELHI', stateCode: 'DL', taxCode: '07' },
  ];
  assert.equal(stateOfExporter(states, 'hr', '07AAACI1234A1Z5').stateName, 'HARYANA');
  assert.equal(stateOfExporter(states, 'Delhi ', '').stateName, 'DELHI');
  assert.equal(stateOfExporter(states, 'NOIDA (U.P.)', '06AAACI1234A1Z5').stateName, 'HARYANA');
  assert.equal(stateOfExporter(states, '', 'AAACI1234A'), undefined);
  assert.equal(stateOfExporter([], 'HR', ''), undefined);
});

test('the state of origin follows the exporter, but not once it was chosen by hand', () => {
  const haryana = { taxCode: '06', stateName: 'HARYANA' };
  const delhi = { stateOriginCode: '07', stateOriginName: 'DELHI' };
  const inHaryana = { stateOriginCode: '06', stateOriginName: 'HARYANA' };
  assert.deepEqual(withStateOfOrigin({}, undefined, haryana), inHaryana);
  assert.deepEqual(withStateOfOrigin(delhi, '07', haryana), inHaryana);
  assert.equal(withStateOfOrigin(delhi, '27', haryana), delhi); // by hand: Delhi goods of a Maharashtra exporter
  assert.equal(withStateOfOrigin(delhi, undefined, haryana), delhi); // a saved job just opened
  assert.deepEqual(withStateOfOrigin(delhi, '07', undefined), { stateOriginCode: '', stateOriginName: '' });
  const blank = {};
  assert.equal(withStateOfOrigin(blank, undefined, undefined), blank);
});

test('a branch without an address says so', () => {
  assert.equal(
    branchLabel({ branchSrNo: '0', branchName: 'DEFAULT', address1: null }),
    '0 - no address in Party Master',
  );
});

test('options come in the order of the Sr No and keep the Sr No of an old job', () => {
  const branches = [
    { branchSrNo: '25', address1: 'C' },
    { branchSrNo: '0', address1: 'A' },
    { branchSrNo: 3, address1: 'B' },
  ];
  assert.deepEqual(
    branchSelectOptions(branches, '3').map((option) => option.value),
    ['0', '3', '25'],
  );
  assert.deepEqual(branchSelectOptions(branches, '9').at(-1), { value: '9', label: '9 (on this job)' });
  assert.deepEqual(branchSelectOptions(undefined, ''), []);
});

test('address lines that fit the Shipping Bill are kept as the Party Master has them', () => {
  assert.deepEqual(addressInTwoLines(' PLOT NO. 154 M, SECTOR-7, ', 'PHASE-2, IMT MANESAR'), {
    address1: 'PLOT NO. 154 M, SECTOR-7,',
    address2: 'PHASE-2, IMT MANESAR',
    lost: '',
  });
  assert.deepEqual(addressInTwoLines(null, undefined), { address1: '', address2: '', lost: '' });
});

test('a line longer than 35 characters is written over the two lines, whole words at a time', () => {
  const long = 'KHASRA NO. 1234/56, VILLAGE BEHRAMPUR ROAD, NEAR OLD POWER HOUSE';
  const lines = addressInTwoLines(long, '');
  assert.equal(lines.address1, 'KHASRA NO. 1234/56, VILLAGE');
  assert.equal(lines.address2, 'BEHRAMPUR ROAD, NEAR OLD POWER');
  assert.equal(lines.lost, 'HOUSE');
  assert.ok(lines.address1.length <= 35 && lines.address2.length <= 35);
  // the second line of the master follows the first: nothing is dropped while there is room
  const joined = addressInTwoLines('PLOT NO. 12, OKHLA INDUSTRIAL AREA PHASE I', 'NEW DELHI');
  assert.deepEqual(joined, { address1: 'PLOT NO. 12, OKHLA INDUSTRIAL AREA', address2: 'PHASE I NEW DELHI', lost: '' });
  assert.match(addressLostMessage(lines.lost), /Left out: "HOUSE"/);
  assert.equal(addressLostMessage(''), '');
});

test('a word longer than a line is broken, not dropped', () => {
  const lines = addressInTwoLines('A'.repeat(40), 'B');
  assert.equal(lines.address1, 'A'.repeat(35));
  assert.equal(lines.address2, 'AAAAA B');
  assert.equal(lines.lost, '');
});

test('an exporter with one AD code gets it; the same code kept twice is one code', () => {
  assert.equal(onlyAdCode([{ adCode: '6450006' }]), '6450006');
  assert.equal(onlyAdCode([{ adCode: '6450006' }, { adCode: ' 6450006 ' }]), '6450006');
  assert.equal(onlyAdCode([{ adCode: '6450006' }, { adCode: '0510005' }]), '');
  assert.equal(onlyAdCode([]), '');
  assert.equal(onlyAdCode(undefined), '');
});

test("the AD code of the exporter chosen before is not carried on to another exporter's job", () => {
  const two = [{ adCode: '6450006' }, { adCode: '0510005' }];
  // no code in the Party Master, or several: the old code goes, unless it is one of this exporter's own
  assert.equal(adCodeForExporter([], '0240003'), '');
  assert.equal(adCodeForExporter(two, '0240003'), '');
  assert.equal(adCodeForExporter(two, '0510005'), '0510005');
  assert.equal(adCodeForExporter(two, ''), '');
  // one code in the Party Master: that one
  assert.equal(adCodeForExporter([{ adCode: '6450006' }], '0240003'), '6450006');
  assert.equal(adCodeForExporter([{ adCode: '6450006' }], ''), '6450006');
});

test('the operator is told when the AD code on the job was changed or removed', () => {
  assert.match(adCodeChangeMessage([], '0240003'), /0240003 is not in this exporter's Party Master - it was removed/);
  assert.match(adCodeChangeMessage([{ adCode: '6450006' }], '0240003'), /changed to 6450006/);
  assert.equal(adCodeChangeMessage([{ adCode: '6450006' }], '6450006'), '');
  assert.equal(adCodeChangeMessage([{ adCode: '6450006' }], ''), '');
  assert.equal(adCodeChangeMessage([{ adCode: 'A' }, { adCode: 'B' }], 'b'), '');
});

test('a branch address entered twice is found, and the operator is told to check the branch code with DGFT', () => {
  // the exporter seen on 26-Dec-2026: every unit but the first and the last twice, so Gurgaon is 14 here and 7 in DGFT
  const unit = (branchSrNo, address1, city, pinCode) => ({ branchSrNo, address1, city, pinCode });
  const branches = [
    unit('1', 'P-4, KASBA INDUSTRIAL ESTATE', 'KOLKATA, WEST BENGAL', '700107'),
    unit('2', 'E-26, B/1 EXTENSION, MOHAN CO-OP', 'NEW DELHI', '110044'),
    unit('3', 'E-26, B/1 Extension, Mohan Co-op', 'New Delhi', '110044'),
    unit('4', 'VALLANKI TOWER,', 'COCHIN', '682035'),
    unit('5', 'VALLANKI TOWER', 'COCHIN', '682035'),
    unit('6', 'A 15, INFOCITY,', 'GURGAON, HARYANA', '122201'),
  ];
  assert.deepEqual(repeatedBranches(branches), [
    ['2', '3'],
    ['4', '5'],
  ]);
  assert.match(
    repeatedBranchMessage(branches),
    /^This exporter has 2 branch address\(es\) entered twice .*\(branch 2 and 3, 4 and 5\).*DGFT button/,
  );
  // different units, and branches with no address at all, raise nothing
  assert.equal(repeatedBranchMessage(branches.filter((branch) => !['3', '5'].includes(branch.branchSrNo))), '');
  assert.equal(repeatedBranchMessage([unit('1', '', '', ''), unit('2', '', '', '')]), '');
  assert.equal(repeatedBranchMessage(undefined), '');
});

test('a branch number taken from DGFT shows the address of the job, not the unit the Party Master keeps under it', () => {
  // seen on 27-Dec-2026: DGFT's branch 7 is the Gurugram unit, the Party Master's 7 an office in Cochin
  const branches = [
    { branchSrNo: '7', address1: 'VALLANKI TOWER,', city: 'COCHIN' },
    { branchSrNo: '14', address1: 'A 15, INFOCITY,', city: 'GURGAON' },
  ];
  const shown = branchSelectOptions(branches, '7', 'PLOT NO. A-15 & A-14 & A-2');
  assert.match(
    shown.find((option) => option.value === '7').label,
    /^7 - PLOT NO\. A-15 & A-14 & A-2 \(on this job; the Party Master has another address under 7\)$/,
  );
  assert.match(shown.find((option) => option.value === '14').label, /^14 - .*A 15, INFOCITY/);
  // the same unit, however the line ends, keeps the master's own label
  assert.match(
    branchSelectOptions(branches, '7', 'Vallanki Tower, Krishna Swamy Road').find((option) => option.value === '7')
      .label,
    /VALLANKI TOWER/,
  );
  assert.match(branchSelectOptions(branches, '7').find((option) => option.value === '7').label, /VALLANKI TOWER/);
});

test('the DGFT branch list is narrowed by the words typed, and a row keeps its place in the whole list', () => {
  const branches = [
    { srNo: '1', address: 'PLOT NO.39, SECTOR-68, IMT FARIDABAD', pinCode: '121004', gstin: '06AAACI0645J1ZS' },
    { srNo: '7', address: 'A-15, Infocity, Sector 33-34, Gurgaon', pinCode: '122001', gstin: '' },
    { srNo: '41', address: 'Plot 12, Sector 68, IMT, Faridabad', pinCode: '121004', gstin: '06AAACI0645J2ZR' },
  ];
  const textOf = (branch) => [branch.srNo, branch.address, branch.pinCode, branch.gstin].join(' ');
  const found = (typed) => rowsWithWords(branches, typed, textOf).map(({ index }) => index);
  assert.deepEqual(found(''), [0, 1, 2]);
  assert.deepEqual(found('  '), [0, 1, 2]);
  // capitals and commas make no difference; every word has to be there
  assert.deepEqual(found('faridabad'), [0, 2]);
  assert.deepEqual(found('sector 68 imt plot no'), [0]);
  // a part of a word is enough, as while typing: "farid", the first digits of a PIN
  assert.deepEqual(found('infoc gurg'), [1]);
  assert.deepEqual(found('1220'), [1]);
  assert.deepEqual(found('122001'), [1]);
  assert.deepEqual(found('j2zr'), [2]);
  assert.deepEqual(found('mumbai'), []);
  assert.deepEqual(rowsWithWords(undefined, 'x', textOf), []);
  assert.equal(rowsWithWords(branches, 'gurgaon', textOf)[0].row, branches[1]);
});
