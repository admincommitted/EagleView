import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MARKS_LIMIT,
  MARKS_TEXTS,
  addMarksText,
  hasMarksText,
  marksProblem,
  plainMarks,
  removeMarksText,
} from '../../frontend/src/utils/exportMarks.js';

const [rodtep, rosctl] = MARKS_TEXTS;

test('a text goes in front of the marks, the second one after the first', () => {
  const one = addMarksText('BOX 1 TO 5', rodtep);
  assert.equal(one, `${rodtep.text}, BOX 1 TO 5`);
  assert.equal(addMarksText(one, rosctl), `${rodtep.text}, ${rosctl.text}, BOX 1 TO 5`);
  assert.equal(addMarksText('', rosctl), rosctl.text);
});

test('the same text is not put in twice, also when it was typed with curly quotes', () => {
  const filed =
    '\u201CWE INTEND TO CLAIM REWARDS UNDER REMISSION ON DUTY OR TAXES ON EXPORT PRODUCTS (RODTEP),(SUPPLIER-X';
  assert.ok(hasMarksText(filed, rodtep));
  assert.equal(addMarksText(filed, rodtep), plainMarks(filed));
  assert.equal(plainMarks('\u201CA\u201D \u2013 B\u2019S'), '"A" - B\'S');
});

test('picking it again takes it out and leaves the rest', () => {
  for (const entry of MARKS_TEXTS) assert.equal(removeMarksText(addMarksText('BOX 1', entry), entry), 'BOX 1');
  assert.equal(removeMarksText(addMarksText(rodtep.text, rosctl), rodtep), rosctl.text);
  assert.equal(removeMarksText('CLAIM UNDER (RODTEP)', rodtep), null);
});

test('more than the Shipping Bill takes is refused, never cut', () => {
  assert.equal(addMarksText('X'.repeat(MARKS_LIMIT - 10), rodtep), null);
  for (const entry of MARKS_TEXTS) assert.match(entry.text, /^[ -~]+$/);
});

test('a claim written here that no item makes is reported', () => {
  assert.match(marksProblem(rodtep.text, { rodtep: false, rosctl: true }), /^RoDTEP is written/);
  assert.equal(marksProblem(rodtep.text, { rodtep: true }), '');
  assert.equal(marksProblem(rodtep.text, null), '');
});
