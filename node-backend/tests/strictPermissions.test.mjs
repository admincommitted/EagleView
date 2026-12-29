// A user with no rights saved in User Management can do nothing - unless .env says STRICT_PERMISSIONS=false.
// The rule used to be the other way round (nothing saved = everything), which let in a new user whose rights were
// simply forgotten.
// Run: node --test tests/strictPermissions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { strictPermissions } from '../src/middlewares/permissions.middleware.js';

const withLine = (value, check) => {
  const before = process.env.STRICT_PERMISSIONS;
  if (value === undefined) delete process.env.STRICT_PERMISSIONS;
  else process.env.STRICT_PERMISSIONS = value;
  try {
    check();
  } finally {
    if (before === undefined) delete process.env.STRICT_PERMISSIONS;
    else process.env.STRICT_PERMISSIONS = before;
  }
};

test('without a line in .env the rights are strict', () => {
  withLine(undefined, () => assert.equal(strictPermissions(), true));
  withLine('', () => assert.equal(strictPermissions(), true));
});

test('only a clear "off" brings the old rule back', () => {
  for (const word of ['false', 'FALSE', '0', 'off', 'no', ' Off ']) {
    withLine(word, () => assert.equal(strictPermissions(), false, `"${word}" switches it off`));
  }
});

test('any other word leaves the rights strict', () => {
  for (const word of ['true', '1', 'on', 'yes', 'maybe', 'strict']) {
    withLine(word, () => assert.equal(strictPermissions(), true, `"${word}" stays strict`));
  }
});
