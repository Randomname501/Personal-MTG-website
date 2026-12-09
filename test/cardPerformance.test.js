import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardNotes, getCardPerformance, flaggedByDeck } from '../lib/cardPerformance.js';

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

test('getCardPerformance tallies deck cards and orders notes newest-first', () => {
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

  assert.deepEqual(perf[0], {
    scryfallId: 'a', name: 'Sol Ring', good: 1, bad: 0, replace: 0,
    notes: [{ gameId: 'g1', date: g1.createdAt, result: 'win', rating: 'good', note: 'great' }],
  });
  assert.equal(perf[1].scryfallId, 'b');
  assert.equal(perf[1].replace, 1);
  assert.equal(perf[1].bad, 1);
  assert.equal(perf[1].notes[0].note, 'slow');
  assert.equal(perf.length, 2); // the cut card 'x' is not on the deck view
});

test('flaggedByDeck lists only decks with cards rated Replace, most-flagged first', () => {
  const decks = [
    { _id: 'd1', name: 'Golgari', cards: [{ scryfallId: 'a', name: 'Cultivate' }, { scryfallId: 'b', name: 'Opt' }, { scryfallId: 'c', name: 'Bolt' }] },
    { _id: 'd2', name: 'Clean', cards: [{ scryfallId: 'a', name: 'Cultivate' }] },
  ];
  const games = [
    { deck: 'd1', createdAt: '2026-01-01', cardNotes: [{ scryfallId: 'b', rating: 'replace' }, { scryfallId: 'a', rating: 'good' }] },
    { deck: 'd1', createdAt: '2026-01-02', cardNotes: [{ scryfallId: 'c', rating: 'replace' }, { scryfallId: 'b', rating: 'replace' }] },
    { deck: 'd1', createdAt: '2026-01-03', cardNotes: [{ scryfallId: 'gone', name: 'Cut card', rating: 'replace' }] },
  ];
  assert.deepEqual(flaggedByDeck(decks, games), [
    { _id: 'd1', name: 'Golgari', count: 2, names: ['Opt', 'Bolt'], more: 0 },
  ]);
});
