import test from 'node:test';
import assert from 'node:assert/strict';
import { capitalsWhileTyping } from '../../frontend/src/utils/capitalTyping.js';

const box = (fields) => ({
  tagName: 'INPUT',
  type: 'text',
  selectionStart: 2,
  selectionEnd: 2,
  marked: false,
  cursor: null,
  closest() {
    return this.marked ? {} : null;
  },
  setSelectionRange(start, end) {
    this.cursor = [start, end];
  },
  ...fields,
});
const typedIn = (fields) => {
  const target = box(fields);
  capitalsWhileTyping({ target });
  return target;
};

test('text typed in a box or a text area becomes capitals and the cursor stays where it was', () => {
  const input = typedIn({ value: 'ladies Blouse 12' });
  assert.equal(input.value, 'LADIES BLOUSE 12');
  assert.deepEqual(input.cursor, [2, 2]);
  assert.equal(typedIn({ tagName: 'TEXTAREA', type: 'textarea', value: 'box 1 to 5' }).value, 'BOX 1 TO 5');
});

test('a PIN, a ticked box and a box marked to keep its case are left as typed', () => {
  assert.equal(typedIn({ type: 'password', value: 'Secret1' }).value, 'Secret1');
  assert.equal(typedIn({ type: 'checkbox', value: 'on' }).value, 'on');
  assert.equal(typedIn({ marked: true, value: 'loginId' }).value, 'loginId');
  assert.equal(typedIn({ tagName: 'SELECT', value: 'abc' }).value, 'abc');
});

test('text already in capitals is not touched', () => {
  const input = typedIn({ value: 'ABC 12' });
  assert.equal(input.cursor, null);
  capitalsWhileTyping({});
  capitalsWhileTyping(undefined);
});
