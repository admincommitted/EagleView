// The e-Sanchit documents of the Export jobs, as F7 on IRN lists them (esanchitDocuments.service.js). No database is read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { documentLine, documentsOfJobs } from '../src/modules/customs/export-job/esanchitDocuments.service.js';

const invoice = {
  irn: '2026121500000011',
  drn: '2026121500000007',
  docCode: '331000',
  fileName: 'INVOICE.pdf',
  issuerName: 'METSO',
  beneficiaryName: 'SCHWAB',
  docFor: 'Invoice',
};
const packing = { irn: '2026121500000012', docCode: '271000', issuingParty: 'METSO', issuerAddress: 'PLOT 12' };

test('a document keeps what the form needs, whichever screen saved it', () => {
  const line = documentLine(packing, 'NDL/AE/14');
  assert.deepEqual(
    [line.jobNo, line.docFor, line.irn, line.docCode, line.issuerName, line.issuerAddress1, line.fileType],
    ['NDL/AE/14', 'Item', '2026121500000012', '271000', 'METSO', 'PLOT 12', 'PDF'],
  );
  const fromFile = documentLine(
    {
      _icegate: {
        imageReferenceNumber: '2026010100000001',
        documentTypeCode: '380000',
        documentIssuingPartyName: 'ABC',
        documentReferenceNo: 'REF 1',
        fileType: 'pdf',
      },
    },
    'NDL/AE/2',
    'SB',
  );
  assert.deepEqual(
    [fromFile.irn, fromFile.docCode, fromFile.issuerName, fromFile.refNo, fromFile.docFor, fromFile.fileType],
    ['2026010100000001', '380000', 'ABC', 'REF 1', 'SB', 'PDF'],
  );
});

test('every document with an IRN is listed once, the newest job first', () => {
  const jobs = [
    {
      id: 9,
      jobNo: 'NDL/AE/9',
      additionalData: JSON.stringify({
        eSanchitList: [{ irn: '2026121800000099', docCode: '101000' }],
        shipperName: 'X',
      }),
    },
    { id: 7, jobNo: 'NDL/AE/7', additionalData: null },
    { id: 5, jobNo: 'NDL/AE/5', additionalData: '{broken' },
  ];
  const itemRows = [
    {
      exportJobId: 7,
      eSanchitList: JSON.stringify([invoice, packing, { docCode: '999', fileName: 'NOT UPLOADED.pdf' }]),
    },
    { exportJobId: 7, eSanchitList: JSON.stringify([invoice]) }, // the invoice again, on the second item
    { exportJobId: 5, eSanchitList: [{ ...invoice, fileName: 'OLD COPY.pdf' }, null] },
    { exportJobId: 9, eSanchitList: 'oops' },
  ];
  const lines = documentsOfJobs(jobs, itemRows);
  assert.deepEqual(
    lines.map((line) => [line.jobNo, line.irn, line.docCode, line.docFor, line.fileName]),
    [
      ['NDL/AE/9', '2026121800000099', '101000', 'SB', ''],
      ['NDL/AE/7', '2026121500000011', '331000', 'Invoice', 'INVOICE.pdf'],
      ['NDL/AE/7', '2026121500000012', '271000', 'Item', ''],
    ],
  );
  assert.equal(documentsOfJobs(jobs, itemRows, 2).length, 2);
  assert.deepEqual(documentsOfJobs([], []), []);
  assert.deepEqual(documentsOfJobs(undefined, undefined), []);
});
