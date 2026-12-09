import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardNotes, getCardPerformance } from '../lib/cardPerformance.js';

const deck = [
  { scryfallId: 'a', name: 'Sol Ring' },
  { scryfallId: 'b', name: 'Cultivate' },
];

test('parseCardNotes keeps rated and noted rows, drops empty ones', () => {
  const out = parseCardNotes({ cards: { a: { rating: 'good', note: '' }, b: { rating: '', note: '  ' } } }, deck, []);
  assert.deepEqual(out, [{ scryfallId: 'a', name: 'Sol Ring', rating: 'good' }]);
});

test('parseCardNotes drops an invalid rating but keeps the note', () => {
  const out = parseCardNotes({ cards: { b: { rating: 'great', note: ' slow ' } } }, deck, []);
  assert.deepEqual(out, [{ scryfallId: 'b', name: 'Cultivate', note: 'slow' }]);
});

test('parseCardNotes ignores scryfallIds not in the deck or existing notes', () => {
  assert.deepEqual(parseCardNotes({ cards: { zzz: { rating: 'bad' } } }, deck, []), []);
});

test('parseCardNotes keeps a cut card already on the game', () => {
  const existing = [{ scryfallId: 'x', name: 'Old Card', rating: 'bad' }];
  const out = parseCardNotes({ cards: { x: { rating: 'replace' } } }, deck, existing);
  assert.deepEqual(out, [{ scryfallId: 'x', name: 'Old Card', rating: 'replace' }]);
});

test('parseCardNotes truncates notes to 500 chars and takes the name from the server', () => {
  const [row] = parseCardNotes({ cards: { a: { note: 'n'.repeat(600), name: 'Forged' } } }, deck, []);
  assert.equal(row.note.length, 500);
  assert.equal(row.name, 'Sol Ring');
});

test('parseCardNotes tolerates a missing cards field', () => {
  assert.deepEqual(parseCardNotes({}, deck, undefined), []);
});

test('getCardPerformance tallies, orders notes newest-first, and splits cut cards', () => {
  const g1 = {
    _id: 'g1', createdAt: new Date('2026-01-01'), result: 'win',
    cardNotes: [{ scryfallId: 'a', name: 'Sol Ring', rating: 'good', note: 'great' }, { scryfallId: 'b', name: 'Cultivate', rating: 'replace' }],
  };
  const g2 = {
    _id: 'g2', createdAt: new Date('2026-02-01'), result: 'loss',
    cardNotes: [{ scryfallId: 'b', name: 'Cultivate', rating: 'bad', note: 'slow' }, { scryfallId: 'x', name: 'Old Card', rating: 'replace' }],
  };
  const g3 = { _id: 'g3', createdAt: new Date('2026-03-01'), result: 'draw' };

  const perf = getCardPerformance(deck, [g1, g3, g2]);

  assert.deepEqual(perf.cards[0], {
    scryfallId: 'a', name: 'Sol Ring', good: 1, bad: 0, replace: 0,
    notes: [{ gameId: 'g1', date: g1.createdAt, result: 'win', rating: 'good', note: 'great' }],
  });
  assert.equal(perf.cards[1].scryfallId, 'b');
  assert.equal(perf.cards[1].replace, 1);
  assert.equal(perf.cards[1].bad, 1);
  assert.equal(perf.cards[1].notes[0].note, 'slow');
  assert.equal(perf.cutCards.length, 1);
  assert.equal(perf.cutCards[0].name, 'Old Card');
  assert.equal(perf.cutCards[0].replace, 1);
  assert.deepEqual(perf.needsReplacing.map((r) => r.scryfallId), ['b', 'x']);
});
