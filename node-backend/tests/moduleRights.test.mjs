// APIs that belong to the screens of a few modules: a change needs a right there, reading stays open.
import assert from 'node:assert/strict';
import test from 'node:test';
import { KEYS, groupForWriteApi } from '../src/utils/common/moduleCatalog.js';

test('party lists of iCAFFE, DGFT, IGM enquiry and PDF reading need the right of their own screens', () => {
  const modulesOf = (path) => groupForWriteApi(path).modules;
  assert.deepEqual(modulesOf('/api/icaffe-parties/12/import'), ['Core Masters']);
  assert.deepEqual(modulesOf('/api/dgft/iec/start'), ['Core Masters']);
  assert.deepEqual(modulesOf('/api/icegate-enquiry/sea-igm'), ['Bill of Entry (Import)']);
  assert.deepEqual(modulesOf('/api/ai-extractor/extract-invoice'), [
    'Bill of Entry (Import)',
    'Shipping Bill (Export)',
    'System Settings',
  ]);
  for (const path of ['/api/icaffe-parties', '/api/dgft', '/api/icegate-enquiry', '/api/ai-extractor'])
    for (const key of modulesOf(path)) assert.ok(KEYS.has(key), key);
});
