import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readViewOptions, filterByName } from '../lib/deckView.js';

test('readViewOptions defaults and rejects unknown values', () => {
  assert.deepEqual(readViewOptions({}), { view: 'grid', group: 'type', dir: 'asc', q: '' });
  assert.deepEqual(readViewOptions({ view: 'list', group: 'cmc', dir: 'desc', q: '  sol ' }), { view: 'list', group: 'cmc', dir: 'desc', q: 'sol' });
  const junk = readViewOptions({ view: 'x', group: ['type', 'cmc'], dir: 1, q: 'a'.repeat(200) });
  assert.deepEqual({ ...junk, q: junk.q.length }, { view: 'grid', group: 'type', dir: 'asc', q: 100 });
});

test('filterByName matches part of a name, ignoring case', () => {
  const cards = [{ name: 'Sol Ring' }, { name: 'Cultivate' }];
  assert.deepEqual(filterByName(cards, 'SOL'), [{ name: 'Sol Ring' }]);
  assert.equal(filterByName(cards, '').length, 2);
  assert.deepEqual(filterByName(undefined, 'x'), []);
});
