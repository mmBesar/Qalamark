import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint } from '../app/src/lib/fingerprint.ts';
import { pickerFor } from '../app/src/lib/frontmatter.ts';

test('a note\'s fingerprint ignores line endings and trailing space, and sees real edits', () => {
  assert.equal(fingerprint('a\r\nb\n'), fingerprint('a\nb'));
  assert.notEqual(fingerprint('a\nb'), fingerprint('a\nc'));
  assert.notEqual(fingerprint(''), fingerprint('x'));
});
test('which property gets a calendar or a clock', () => {
  assert.equal(pickerFor('whatever', '2026-12-01'), 'date');
  assert.equal(pickerFor('whatever', '2026-12-01 09:30'), 'datetime');
  assert.equal(pickerFor('whatever', '09:30'), 'time');
  assert.equal(pickerFor('due', ''), 'date');
  assert.equal(pickerFor('Release Date', ''), 'date');
  assert.equal(pickerFor('start_time', ''), 'time');
  assert.equal(pickerFor('title', ''), null);
  assert.equal(pickerFor('tags', 'hello'), null);
});
