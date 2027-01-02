// The window that tells the job number right after a NEW export job is saved
// (frontend/src/components/ExportEntry/ExportEntryLayoutParts/jobSavedNotice.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jobSavedNotice } from '../../frontend/src/components/ExportEntry/ExportEntryLayoutParts/jobSavedNotice.js';

test('a new job that got its number is told in a window', () => {
  assert.deepEqual(jobSavedNotice({ id: 1021, jobNo: 'EXP/DEL/26/1015' }, true), {
    title: 'Job saved',
    message: 'The job is saved. Its job number is:',
    big: 'EXP/DEL/26/1015',
    okLabel: 'OK',
  });
  assert.equal(jobSavedNotice({ jobNo: '  NDL/AE/26/0045 ' }, true).big, 'NDL/AE/26/0045');
});

test('a later Save of the same job, or a job without a number yet, shows no window', () => {
  assert.equal(jobSavedNotice({ id: 1021, jobNo: 'EXP/DEL/26/1015' }, false), null);
  assert.equal(jobSavedNotice({ id: 1021, jobNo: 'DRAFT' }, true), null);
  assert.equal(jobSavedNotice({ id: 1021, jobNo: '' }, true), null);
  assert.equal(jobSavedNotice(null, true), null);
});
