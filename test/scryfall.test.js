import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { searchCards, getCardById, getCardByName, getCardsByNames } from '../lib/scryfall.js';

let server;
let baseUrl;
let collectionCalls = 0;

const NORMAL_CARD = {
  id: 'abc-123',
  name: 'Counterspell',
  mana_cost: '{U}{U}',
  cmc: 2,
  colors: ['U'],
  type_line: 'Instant',
  oracle_text: 'Counter target spell.',
  prices: { usd: '1.50' },
  image_uris: { normal: 'http://img/cs.jpg' },
};
const DFC_CARD = {
  id: 'dfc-1',
  name: 'Delver of Secrets // Insectile Aberration',
  cmc: 1,
  type_line: 'Creature — Human Wizard // Creature — Insect',
  card_faces: [
    { mana_cost: '{U}', colors: ['U'], oracle_text: 'Transform at upkeep.', image_uris: { normal: 'http://img/delver.jpg' } },
    { mana_cost: '', colors: ['U'], oracle_text: 'Flying', image_uris: { normal: 'http://img/aberration.jpg' } },
  ],
};

before(async () => {
  server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    res.setHeader('content-type', 'application/json');
    if (u.pathname === '/cards/search') {
      const q = u.searchParams.get('q');
      if (q === 'counterspell') return res.end(JSON.stringify({ data: [NORMAL_CARD] }));
      if (q === 'many') {
        const data = Array.from({ length: 30 }, (_, i) => ({
          id: `m${i}`, name: `Card ${i}`, mana_cost: '', cmc: 0, colors: [], type_line: 'Land', image_uris: { normal: '' },
        }));
        return res.end(JSON.stringify({ data }));
      }
      res.statusCode = 404; // Scryfall's no-match behavior
      return res.end(JSON.stringify({ object: 'error', details: 'no cards found' }));
    }
    if (u.pathname === '/cards/named' && u.searchParams.get('fuzzy') === 'slow') return; // never answers
    if (u.pathname === '/cards/abc-123') return res.end(JSON.stringify(NORMAL_CARD));
    if (u.pathname === '/cards/dfc-1') return res.end(JSON.stringify(DFC_CARD));
    if (u.pathname === '/cards/collection' && req.method === 'POST') {
      collectionCalls += 1;
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        const { identifiers } = JSON.parse(body);
        const known = { counterspell: NORMAL_CARD, 'delver of secrets': DFC_CARD };
        const data = [];
        const notFound = [];
        for (const id of identifiers) {
          const card = known[id.name.toLowerCase()];
          if (card) data.push(card);
          else notFound.push(id);
        }
        res.end(JSON.stringify({ data, not_found: notFound }));
      });
      return;
    }
    if (u.pathname === '/cards/named') {
      const fuzzy = u.searchParams.get('fuzzy');
      if (fuzzy === 'counterspel') return res.end(JSON.stringify(NORMAL_CARD));
      if (fuzzy === 'explode') { res.statusCode = 500; return res.end(JSON.stringify({ object: 'error' })); }
      res.statusCode = 404;
      return res.end(JSON.stringify({ object: 'error' }));
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ object: 'error' }));
  });
  await new Promise((resolve) => {
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      process.env.SCRYFALL_API_BASE = baseUrl;
      resolve();
    });
  });
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

test('searchCards normalizes a card into the snapshot shape', async () => {
  const cards = await searchCards('counterspell');
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0], {
    scryfallId: 'abc-123',
    name: 'Counterspell',
    manaCost: '{U}{U}',
    cmc: 2,
    colors: ['U'],
    typeLine: 'Instant',
    imageUrl: 'http://img/cs.jpg',
    oracleText: 'Counter target spell.',
    priceUsd: '1.50',
  });
});

test('searchCards returns [] when Scryfall 404s on no matches', async () => {
  assert.deepEqual(await searchCards('nomatchxyz'), []);
});

test('searchCards caps results at 20', async () => {
  const cards = await searchCards('many');
  assert.equal(cards.length, 20);
});

test('getCardById pulls mana cost, colors and image from the front face of a DFC', async () => {
  const card = await getCardById('dfc-1');
  assert.equal(card.manaCost, '{U}');
  assert.deepEqual(card.colors, ['U']);
  assert.equal(card.imageUrl, 'http://img/delver.jpg');
  assert.equal(card.cmc, 1);
  assert.equal(card.oracleText, 'Transform at upkeep.\n//\nFlying');
  assert.equal(card.priceUsd, null);
});

test('getCardByName fuzzy-matches and normalizes the card', async () => {
  const card = await getCardByName('counterspel');
  assert.equal(card.scryfallId, 'abc-123');
  assert.equal(card.name, 'Counterspell');
  assert.equal(card.imageUrl, 'http://img/cs.jpg');
});

test('getCardByName returns null when Scryfall 404s', async () => {
  assert.equal(await getCardByName('nomatchxyz'), null);
});

test('getCardByName throws on other Scryfall errors', async () => {
  await assert.rejects(() => getCardByName('explode'), /Scryfall name lookup failed: 500/);
});

test('getCardsByNames matches names case-insensitively, including a DFC front face', async () => {
  const found = await getCardsByNames(['COUNTERSPELL', 'Delver of Secrets', 'Nope Card']);
  assert.equal(found.get('counterspell').scryfallId, 'abc-123');
  assert.equal(found.get('delver of secrets').scryfallId, 'dfc-1');
  assert.equal(found.has('nope card'), false);
});

test('getCardsByNames batches requests at 75 names each', async () => {
  collectionCalls = 0;
  const names = Array.from({ length: 80 }, (_, i) => `Card ${i}`);
  const found = await getCardsByNames(names);
  assert.equal(collectionCalls, 2);
  assert.equal(found.size, 0);
});

test('getCardByName gives up on a Scryfall that never answers', async () => {
  const started = Date.now();
  process.env.SCRYFALL_TIMEOUT_MS = '50';
  try {
    await assert.rejects(getCardByName('slow'));
  } finally {
    delete process.env.SCRYFALL_TIMEOUT_MS;
  }
  assert.ok(Date.now() - started < 2000);
});
