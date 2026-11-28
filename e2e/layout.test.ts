import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLayout, defaultLayout, placeModule, nudgeModule, railModules, sideOf } from '../app/src/lib/layout.ts';

test('layout: a fresh install gets the defaults, with open notes not a rail icon of its own', () => {
  const l = cleanLayout(undefined);
  assert.deepEqual(l.start, ['files', 'search', 'recent']);
  assert.deepEqual(l.end, ['outline']);
  assert.deepEqual(l.hidden, ['open']);
  assert.deepEqual(railModules(l, 'start', 'side'), ['files', 'search', 'recent']);
  l.start.push('open');
  assert.deepEqual(railModules(l, 'start', 'panel').at(-1), 'open');
  assert.ok(!railModules(l, 'start', 'side').includes('open'));
});

test('layout: junk is cleaned, each module is in exactly one place, new modules arrive at home', () => {
  const l = cleanLayout({ start: ['files', 'files', 'nope', 'search'], end: ['search'], hidden: [], startWidth: 99999, startModule: 'recent' });
  assert.deepEqual(l.start, ['files', 'search', 'open', 'recent']);
  assert.deepEqual(l.end, ['outline']);
  assert.equal(l.startModule, 'recent');
  assert.equal(l.startWidth, 560);
  const all = [...l.start, ...l.end, ...l.hidden];
  assert.equal(new Set(all).size, all.length);
});

test('layout: moving and hiding a module keeps the panels sensible', () => {
  let l = defaultLayout();
  l = placeModule(l, 'search', 'end');
  assert.equal(sideOf(l, 'search'), 'end');
  assert.deepEqual(l.end, ['outline', 'search']);
  assert.deepEqual(l.start, ['files', 'recent']);
  l = { ...l, startModule: 'recent' };
  l = placeModule(l, 'recent', 'hidden');
  assert.equal(l.startModule, 'files', 'the panel moves on to another module');
  const none = placeModule(placeModule(placeModule(defaultLayout(), 'files', 'hidden'), 'search', 'hidden'), 'recent', 'hidden');
  assert.equal(none.startOpen, false, 'nothing left on a side: its panel is shut');
});

test('layout: nudging stays inside the side', () => {
  const l = defaultLayout();
  assert.deepEqual(nudgeModule(l, 'search', -1).start, ['search', 'files', 'recent']);
  assert.deepEqual(nudgeModule(l, 'files', -1).start, l.start);
  assert.deepEqual(nudgeModule(l, 'recent', 1).start, l.start);
});
