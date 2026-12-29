// What the Shipping Bill file gets from two windows of an item: the SW statements with their "Statement For", and the
// STR Detail rows (src/utils/customs/IcegateJsonBuilder.js). No database is read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statementsOfItems, strRowsOfItems } from '../src/utils/customs/IcegateJsonBuilder.js';

const place = (row) => [
  row.invoiceSerialNumber,
  row.itemSerialNumber,
  row.statementType,
  row.statementCode || row.statementText,
];

test('a statement goes to the item, to its invoice or to the whole Shipping Bill', () => {
  const rows = statementsOfItems([
    {
      invSr: 2,
      itemSr: 3,
      swStatements: [
        { typeCode: 'DEC', statementCode: 'CUF02', statementFor: 'I' },
        { typeCode: 'REM', statementCode: 'Select', text: 'FOR THE INVOICE', statementFor: 'INVOICE' },
        { typeCode: 'DEC', statementCode: 'DB001', statementFor: 'SB' },
        { typeCode: 'UTG', statementCode: 'UT01' }, // saved before the list had three choices: of the item
        { typeCode: 'DEC', statementCode: 'DB002', statementFor: 'M' }, // iCAFFE's code for SB
        { typeCode: 'DEC', statementCode: 'DB003', statementFor: 'N' }, // iCAFFE's code for Invoice
        { typeCode: 'Select', statementCode: 'X' },
      ],
    },
  ]);
  assert.deepEqual(rows.map(place), [
    [2, 3, 'DEC', 'CUF02'],
    [2, 0, 'REM', 'FOR THE INVOICE'],
    [0, 0, 'DEC', 'DB001'],
    [2, 3, 'UTG', 'UT01'],
    [0, 0, 'DEC', 'DB002'],
    [2, 0, 'DEC', 'DB003'],
  ]);
});

test('a statement of the invoice or of the Shipping Bill typed on two items is written once', () => {
  const shared = [
    { typeCode: 'DEC', statementCode: 'DB001', statementFor: 'SB' },
    { typeCode: 'REM', text: 'NOTE', statementFor: 'INVOICE' },
    { typeCode: 'DEC', statementCode: 'RD001', statementFor: 'I' },
  ];
  const rows = statementsOfItems([
    { invSr: 1, itemSr: 1, swStatements: shared },
    { invSr: 1, itemSr: 2, swStatements: shared },
    { invSr: 2, itemSr: 1, swStatements: shared },
  ]);
  assert.deepEqual(rows.map(place), [
    [0, 0, 'DEC', 'DB001'],
    [1, 0, 'REM', 'NOTE'],
    [1, 1, 'DEC', 'RD001'],
    [1, 2, 'DEC', 'RD001'],
    [2, 0, 'REM', 'NOTE'], // the second invoice has its own
    [2, 1, 'DEC', 'RD001'],
  ]);
  assert.deepEqual(statementsOfItems([{ invSr: 1, itemSr: 1 }, { swStatements: 'x' }]), []);
});

test('STR Detail: the item codes of the items with STR = Y, numbered within the item', () => {
  const rows = strRowsOfItems([
    {
      invSr: 1,
      itemSr: 1,
      str: 'Y',
      strRows: [{ itemCode: 's101', description: 'PORT', rate: '2' }, { description: 'NO CODE' }, { itemCode: 'S102' }],
    },
    { invSr: 1, itemSr: 2, str: 'N', strRows: [{ itemCode: 'S999' }] },
    { invSr: 2, itemSr: 1, str: 'Y', strRows: '[{"itemCode":"ABCDEFGHIJ"}]' },
    { invSr: 2, itemSr: 2, str: 'Y' },
  ]);
  assert.deepEqual(rows, [
    { invoiceSerialNumber: 1, itemNo: 1, srNo: 1, itemCode: 'S101' },
    { invoiceSerialNumber: 1, itemNo: 1, srNo: 2, itemCode: 'S102' },
    { invoiceSerialNumber: 2, itemNo: 1, srNo: 1, itemCode: 'ABCDEFGH' },
  ]);
  assert.deepEqual(strRowsOfItems(undefined), []);
});
