import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readViewOptions, groupDeckCards } from '../lib/deckView.js';

const card = (name, typeLine, cmc, colors = [], quantity = 1) => ({ scryfallId: name, name, typeLine, cmc, colors, quantity });
const cards = [
  card('Sol Ring', 'Artifact', 1),
  card('Cultivate', 'Sorcery', 3, ['G']),
  card('Forest', 'Basic Land — Forest', 0, [], 30),
  card('Atraxa', 'Legendary Creature — Phyrexian Angel', 7, ['W', 'U', 'B', 'G']),
  card('Counterspell', 'Instant', 2, ['U']),
];
const opts = (o = {}) => readViewOptions(o);

test('readViewOptions defaults and rejects unknown values', () => {
  assert.deepEqual(readViewOptions({}), { view: 'grid', group: 'type', sort: 'name', q: '' });
  assert.deepEqual(readViewOptions({ view: 'list', group: 'cmc', sort: 'cmc', q: '  sol ' }), { view: 'list', group: 'cmc', sort: 'cmc', q: 'sol' });
  assert.deepEqual(readViewOptions({ view: 'x', group: ['type', 'cmc'], sort: 1, q: 'a'.repeat(200) }).q.length, 100);
  assert.equal(readViewOptions({ view: 'x' }).view, 'grid');
});

test('groupDeckCards puts the commander first, then types in order', () => {
  const groups = groupDeckCards(cards, opts(), 'atraxa');
  assert.deepEqual(groups.map((g) => g.label), ['Commander', 'Land', 'Instant', 'Sorcery', 'Artifact']);
  assert.equal(groups[1].count, 30); // counts sum quantities
});

test('groupDeckCards by mana value uses curve buckets and skips empty ones', () => {
  const groups = groupDeckCards(cards, opts({ group: 'cmc' }), '');
  assert.deepEqual(groups.map((g) => g.label), ['0', '1', '2', '3', '7+']);
});

test('groupDeckCards by color separates multicolor and colorless', () => {
  const groups = groupDeckCards(cards, opts({ group: 'color' }), '');
  assert.deepEqual(groups.map((g) => g.label), ['Blue', 'Green', 'Multicolor', 'Colorless']);
});

test('groupDeckCards sorts within a group by mana value then name', () => {
  const [all] = groupDeckCards(cards, opts({ group: 'none', sort: 'cmc' }), '');
  assert.equal(all.label, 'All cards');
  assert.deepEqual(all.cards.map((c) => c.name), ['Forest', 'Sol Ring', 'Counterspell', 'Cultivate', 'Atraxa']);
});

test('groupDeckCards filters by name, case-insensitively', () => {
  const groups = groupDeckCards(cards, opts({ q: 'SOL' }), '');
  assert.deepEqual(groups.map((g) => g.cards.map((c) => c.name)), [['Sol Ring']]);
});
