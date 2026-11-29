import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transform } from '../app/src/editor/textcmds.ts';

test('sort, reverse, unique, trim', () => {
  assert.equal(transform('sort-asc', 'b\nA\nc\n10\n9'), '9\n10\nA\nb\nc');
  assert.equal(transform('sort-desc', 'a\nb\nc'), 'c\nb\na');
  assert.equal(transform('reverse', '1\n2\n3'), '3\n2\n1');
  assert.equal(transform('unique', 'a\nb\na\nc\nb'), 'a\nb\nc');
  assert.equal(transform('trim', 'a  \n b\t\nc'), 'a\n b\nc');
});
test('case', () => {
  assert.equal(transform('upper', 'abc'), 'ABC');
  assert.equal(transform('lower', 'ABC'), 'abc');
  assert.equal(transform('title', 'hello wORLD (nice day)'), 'Hello World (Nice Day)');
});
