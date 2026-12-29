import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addInMiddleProblem,
  detailsLostWithN,
  isListedUnit,
  fieldsFromTemplate,
  indianStates,
  infoCodeNeeded,
  stateByCode,
  stateByName,
  statementLevelOf,
  statementProblem,
  templateFromItem,
  withHeaderState,
  withoutRefusedDetails,
  withTrueSwitches,
  withTypedState,
} from '../../frontend/src/utils/exportItemForm.js';
import {
  copiedLicenceRows,
  licenceRowsOfItem,
} from '../../frontend/src/components/ExportEntry/Tabs/Schemes/licenceLines.js';

const states = [
  { stateName: 'ARKANSAS', taxCode: '-' },
  { stateName: 'HARYANA', taxCode: '06' },
  { stateName: 'GUJARAT', taxCode: '24' },
  { stateName: 'TAMIL NADU', taxCode: '33' },
  { stateName: 'TELANGANA', taxCode: '36' },
];
const districtsOf = (code) => (Number(code) === 6 ? [['58', 'GURGAON']] : [['438', 'AHMEDABAD']]);
const haryana = { sourceState: 'HARYANA', stateCode: '06', districtCode: '58' };

test('the state code never stays behind when another state is typed', () => {
  assert.deepEqual(withTypedState(haryana, 'GUJ', states, districtsOf), {
    sourceState: 'GUJ',
    stateCode: '',
    districtCode: '',
  });
  assert.deepEqual(withTypedState(haryana, 'GUJARAT', states, districtsOf), {
    sourceState: 'GUJARAT',
    stateCode: '24',
    districtCode: '',
  });
  assert.equal(withTypedState(haryana, 'haryana', states, districtsOf).districtCode, '58');
});

test('the start of a name is enough only when one state has it; foreign states are never taken', () => {
  assert.equal(stateByName(states, 'GUJ', true).taxCode, '24');
  assert.equal(stateByName(states, 'T', true), null);
  assert.equal(stateByName(states, 'ARKANSAS', true), null);
  assert.equal(stateByCode(states, '6').stateName, 'HARYANA');
  assert.equal(stateByCode(states, ''), null);
  // a country kept as one state (NATIONAL, tax code 0) is not an Indian state
  const withNational = [
    ...states,
    { stateName: 'NATIONAL', stateCode: 'NAT', taxCode: '0' },
    { stateName: 'NATIONAL', stateCode: 'NAT', taxCode: '0' },
  ];
  assert.equal(indianStates(withNational).length, indianStates(states).length);
  assert.equal(stateByName(withNational, 'NATIONAL', true), null);
  assert.equal(stateByCode(withNational, '0'), null);
});

test('a new item follows the state of the SB Header until the user picks another one', () => {
  const [, header, gujarat] = states;
  assert.equal(withHeaderState({}, header, '', districtsOf).stateCode, '06');
  assert.equal(withHeaderState(haryana, gujarat, '06', districtsOf).stateCode, '24');
  assert.equal(withHeaderState({ sourceState: 'GUJARAT', stateCode: '24' }, header, '33', districtsOf).stateCode, '24');
});

test('N takes the details out of the item, Y keeps them', () => {
  const item = {
    manfDetails: 'N',
    manfProdCode: 'X',
    mfgCode: 'X',
    reExport: 'N',
    reExports: [{ reExpField3: '1' }],
    swStatement: 'N',
    swStatements: [{ typeCode: 'DEC' }],
    desc: 'A',
  };
  const kept = withoutRefusedDetails(item);
  assert.equal(kept.manfProdCode, '');
  assert.equal(kept.mfgCode, '');
  assert.deepEqual([kept.reExports, kept.swStatements, kept.desc], [[], [], 'A']);
  const yes = { ...item, manfDetails: 'Y', reExport: 'Y', swStatement: 'Y' };
  assert.deepEqual(withoutRefusedDetails(yes), yes);
});

test('an opened item shows Y where it holds details, so nothing goes unseen', () => {
  const opened = withTrueSwitches({
    manfDetails: 'N',
    mfgCode: '07AAAAA0000A1Z5',
    mfgType: 'G',
    reExport: 'N',
    reExports: [{}],
    swStatement: 'N',
  });
  assert.deepEqual(
    [opened.manfDetails, opened.manfProdCode, opened.manfProdCdType, opened.reExport, opened.swStatement],
    ['Y', '07AAAAA0000A1Z5', 'G', 'Y', 'N'],
  );
});

test('Supp Docs at N takes the documents of the item out, and Y shows where an item has some', () => {
  const documents = [
    { irn: '2026122600000001', docCode: '380000' },
    { irn: '2026122600000001', docCode: '271000' },
  ];
  assert.equal(detailsLostWithN('suppDocs', { eSanchitList: documents }), 2);
  assert.equal(detailsLostWithN('suppDocs', {}), 0);
  assert.deepEqual(withoutRefusedDetails({ suppDocs: 'N', eSanchitList: documents }).eSanchitList, []);
  assert.deepEqual(withoutRefusedDetails({ suppDocs: 'Y', eSanchitList: documents }).eSanchitList, documents);
  // an item without documents is left as it is: no empty list is added to it
  assert.deepEqual(withoutRefusedDetails({ suppDocs: 'N', desc: 'A' }), { suppDocs: 'N', desc: 'A' });
  assert.equal(withTrueSwitches({ suppDocs: 'N', eSanchitList: documents }).suppDocs, 'Y');
  assert.equal(withTrueSwitches({ suppDocs: 'N', eSanchitList: [] }).suppDocs, 'N');
});

test('SW info: only the cess and quantity rows may leave the code empty', () => {
  assert.equal(infoCodeNeeded({ swInfoField1: 'DTY', swInfoField2: 'GCESS' }), false);
  assert.equal(infoCodeNeeded({ swInfoField1: 'CHR', swInfoField2: 'SQC' }), false);
  assert.equal(infoCodeNeeded({ swInfoField1: 'DTY', swInfoField2: 'RDT' }), true);
});

test('an empty or repeated SW statement is not added', () => {
  assert.match(statementProblem({ typeCode: 'Select', statementCode: 'Select' }, []), /Type Code/);
  assert.match(statementProblem({ typeCode: 'DEC', statementCode: 'Select' }, []), /Statement Code/);
  assert.equal(statementProblem({ typeCode: 'DEC', statementCode: 'DB001' }, []), '');
  assert.match(
    statementProblem({ typeCode: 'DEC', statementCode: 'DB001' }, [{ typeCode: 'DEC', statementCode: 'DB001' }]),
    /already/,
  );
});

test('Statement For: a statement stands on the item, its invoice or the Shipping Bill', () => {
  assert.deepEqual(['M', 'N'].map(statementLevelOf), ['SB', 'INVOICE']); // iCAFFE's codes
  assert.deepEqual(['SB', 'sb', 'INVOICE', 'Invoice', 'I', 'ITEM', '', undefined, 'Select'].map(statementLevelOf), [
    'SB',
    'SB',
    'INVOICE',
    'INVOICE',
    'ITEM',
    'ITEM',
    'ITEM',
    'ITEM',
    'ITEM',
  ]);
  // the same declaration may stand once on the item and once on the Shipping Bill, not twice on one of them
  const onItem = [{ typeCode: 'DEC', statementCode: 'DB001', statementFor: 'I' }];
  assert.equal(statementProblem({ typeCode: 'DEC', statementCode: 'DB001', statementFor: 'SB' }, onItem), '');
  assert.match(statementProblem({ typeCode: 'DEC', statementCode: 'DB001' }, onItem), /already/);
});

test('a unit box takes only a unit of the unit list', () => {
  const codes = new Set(['KGS', 'NOS']);
  assert.deepEqual(
    ['KGS', ' kgs ', 'KIT', '', undefined].map((unit) => isListedUnit(unit, codes)),
    [true, true, false, true, true],
  );
  // the master not read yet (or empty): nothing is refused
  assert.deepEqual([isListedUnit('KIT', new Set()), isListedUnit('KIT', undefined)], [true, true]);
});

test('Add In Middle needs an item of that number', () => {
  assert.equal(addInMiddleProblem('', [1, 2]), '');
  assert.equal(addInMiddleProblem('2', ['1', '2']), '');
  assert.match(addInMiddleProblem('9', [1, 2]), /no item 9/);
});

test('a template keeps what repeats and brings back nothing else', () => {
  const saved = templateFromItem({
    id: 5,
    scheme: '19 - DRAWBACK',
    ritc: '85177990',
    desc: 'PARTS',
    qty: '10',
    rate: '5',
    cess: 'N',
    cessRows: [{}],
    accessory: 'Y',
    accessoryDesc: 'BOX',
  });
  assert.deepEqual(saved, {
    scheme: '19 - DRAWBACK',
    ritc: '85177990',
    desc: 'PARTS',
    accessory: 'Y',
    accessoryDesc: 'BOX',
  });
  assert.deepEqual(fieldsFromTemplate(JSON.stringify({ ...saved, qty: '99', id: 1 })), saved);
  assert.equal(fieldsFromTemplate('not json'), null);
  assert.equal(fieldsFromTemplate(''), null);
});

test('Copy Licence works the quantity out for the new item, and leaves it empty across units', () => {
  const source = { id: 1, invSr: 1, itemSr: 1, qty: '10', unit: 'NOS' };
  const target = { id: 2, invSr: 1, itemSr: 2, qty: '20', unit: 'NOS', desc: 'SHIRTS' };
  const rows = [
    { id: 'L1', itemId: 1, invNo: '1', itemNo: '1', regNo: 'R1', qty: '5', expQty: '10' },
    { id: 'L2', itemId: 1, invNo: '1', itemNo: '1', regNo: '' },
  ];
  const [copy, ...none] = copiedLicenceRows(licenceRowsOfItem(rows, source, [source, target]), source, target);
  assert.equal(none.length, 0);
  assert.deepEqual([copy.itemId, copy.itemNo, copy.expQty, copy.qty, copy.regNo], [2, '2', '20', '10', 'R1']);
  assert.equal(copiedLicenceRows(rows, source, { ...target, unit: 'KGS' })[0].qty, '');
});

test('licence rows of a job just read from the database are found by invoice and item no', () => {
  const item = { id: 501, invSr: 1, itemSr: 2 };
  assert.equal(licenceRowsOfItem([{ itemId: 17, invNo: '1', itemNo: '2', regNo: 'R' }], item, [item]).length, 1);
});
