import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forced, markAt, setStampsLtr, LRM, RLM } from '../app/src/editor/direction.ts';

test('times keep left to right; marks decide; plain text follows itself', () => {
  setStampsLtr(true);
  assert.equal(forced('00:01:02.500 مرحبا'), 'ltr');
  assert.equal(forced('- 12:30 مرحبا'), 'ltr');
  assert.equal(forced('[00:12:30] نص'), 'ltr');
  assert.equal(forced('مرحبا 12:30'), null);
  assert.equal(forced('1. مرحبا'), null);
  assert.equal(forced(LRM + 'مرحبا'), 'ltr');
  assert.equal(forced('- ' + RLM + 'hello'), 'rtl');
  assert.equal(markAt('## title'), 3);
  assert.equal(markAt('  - [ ] task'), 8);
  setStampsLtr(false);
  assert.equal(forced('00:01 مرحبا'), null);
});
