import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { app } from '../app.js';
import { connectMongo } from '../config/db.js';
import { Deck, GameRecord } from '../models/index.js';

// A client is one isolated cookie jar + request helper, so we can drive the app
// as two different logged-in users in the same test file.
const makeClient = () => {
  const cookies = new Map();
  const cookieHeader = () => [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  const store = (res) => {
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const idx = pair.indexOf('=');
      cookies.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
  };
  const request = async (method, path, form) => {
    const headers = {};
    if (cookies.size) headers.cookie = cookieHeader();
    let body;
    if (form) {
      headers['content-type'] = 'application/x-www-form-urlencoded';
      // Repeated keys for array values (not comma-joined), matching real form posts.
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(form)) {
        if (Array.isArray(value)) for (const v of value) params.append(key, v);
        else params.append(key, value);
      }
      body = params.toString();
    }
    const res = await fetch(baseUrl + path, { method, headers, body, redirect: 'manual' });
    store(res);
    const text = await res.text();
    return { status: res.status, location: res.headers.get('location'), headers: res.headers, text };
  };
  return { request };
};

let baseUrl;
let server;
let alice;

// Flatten opponents into the bracket-syntax field names the real form posts,
// which express.urlencoded({ extended: true }) parses back into an array.
const opponentFields = (opponents) =>
  Object.fromEntries(
    opponents.flatMap((o, i) => [
      [`opponents[${i}][name]`, o.name],
      [`opponents[${i}][deck]`, o.deck],
    ])
  );

// Log a game for a client and return the created GameRecord document.
const logGame = async (client, deckId, opponents, result) => {
  await client.request('POST', '/game-records', {
    deck_id: deckId.toString(),
    ...opponentFields(opponents),
    result,
  });
  return GameRecord.findOne({ 'opponents.deck': opponents[0].deck }).sort({ createdAt: -1, _id: -1 });
};

const solo = (deck, name = 'Ana') => [{ name, deck }];

before(async () => {
  process.env.MONGODB_URI = 'mongodb://localhost:27017/mtg_tracker_games_test';
  await connectMongo();
  await mongoose.connection.dropDatabase();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  alice = makeClient();
  await alice.request('POST', '/register', { username_input: 'Alice', password_input: 'hunter2hunter' });
  await alice.request('POST', '/decks', { name: 'Aggro', format: 'Modern', colors: ['R'] });
  await alice.request('POST', '/decks', { name: 'Control', format: 'Modern', colors: ['U'] });
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const control = await Deck.findOne({ name: 'Control' });
  await logGame(alice, aggro._id, solo('Burn'), 'win');
  await logGame(alice, aggro._id, solo('Tron'), 'loss');
  await logGame(alice, control._id, solo('Goblins'), 'win');
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('match history lists the user\'s games', async () => {
  const res = await alice.request('GET', '/game-records');
  assert.equal(res.status, 200);
  assert.match(res.text, /Match History/);
  assert.match(res.text, /Burn/);
  assert.match(res.text, /Tron/);
  assert.match(res.text, /Goblins/);
});

test('filter by deck shows only that deck\'s games', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const res = await alice.request('GET', `/game-records?deck=${aggro._id}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /Burn/); // Aggro game
  assert.match(res.text, /Tron/); // Aggro game
  assert.doesNotMatch(res.text, /Goblins/); // Control game excluded
});

test('filter by result shows only matching games; invalid result is ignored', async () => {
  const losses = await alice.request('GET', '/game-records?result=loss');
  assert.match(losses.text, /Tron/); // the only loss
  assert.doesNotMatch(losses.text, /Burn/);
  assert.doesNotMatch(losses.text, /Goblins/);

  const bogus = await alice.request('GET', '/game-records?result=bogus');
  assert.match(bogus.text, /Burn/);
  assert.match(bogus.text, /Tron/);
  assert.match(bogus.text, /Goblins/); // unfiltered
});

test('edit page pre-fills and PUT updates the record', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const rec = await logGame(alice, aggro._id, solo('EditMe'), 'win');

  const form = await alice.request('GET', `/game-records/${rec._id}/edit`);
  assert.equal(form.status, 200);
  assert.match(form.text, /Edit Game/);
  assert.match(form.text, /EditMe/); // opponent deck pre-filled
  assert.match(form.text, /Ana/); // opponent name pre-filled

  const control = await Deck.findOne({ name: 'Control' });
  const put = await alice.request('PUT', `/game-records/${rec._id}`, {
    deck_id: control._id.toString(),
    ...opponentFields([{ name: 'Ben', deck: 'Storm' }]),
    result: 'draw',
  });
  assert.equal(put.status, 302);
  assert.equal(put.location, `/game-records/${rec._id}`);

  const updated = await GameRecord.findById(rec._id).lean();
  assert.deepEqual(updated.opponents, [{ name: 'Ben', deck: 'Storm' }]);
  assert.equal(updated.result, 'draw');
  assert.equal(updated.deck.toString(), control._id.toString());
});

test('PUT with an empty opponent deck re-renders the form with an error and no change', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const rec = await logGame(alice, aggro._id, solo('KeepMe'), 'win');

  const put = await alice.request('PUT', `/game-records/${rec._id}`, {
    deck_id: aggro._id.toString(),
    ...opponentFields([{ name: 'Ana', deck: '   ' }]),
    result: 'win',
  });
  assert.equal(put.status, 400);
  assert.match(put.text, /Edit Game/);

  const unchanged = await GameRecord.findById(rec._id).lean();
  assert.equal(unchanged.opponents[0].deck, 'KeepMe');
});

test('PUT with an empty opponent name re-renders the form with an error and no change', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const rec = await logGame(alice, aggro._id, solo('KeepMyName'), 'win');

  const put = await alice.request('PUT', `/game-records/${rec._id}`, {
    deck_id: aggro._id.toString(),
    ...opponentFields([{ name: '  ', deck: 'Storm' }]),
    result: 'win',
  });
  assert.equal(put.status, 400);

  const unchanged = await GameRecord.findById(rec._id).lean();
  assert.equal(unchanged.opponents[0].deck, 'KeepMyName');
});

test('a game can be logged against a full pod of five opponents', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const pod = [
    { name: 'P1', deck: 'PodDeckOne' },
    { name: 'P2', deck: 'PodDeckTwo' },
    { name: 'P3', deck: 'PodDeckThree' },
    { name: 'P4', deck: 'PodDeckFour' },
    { name: 'P5', deck: 'PodDeckFive' },
  ];
  const rec = await logGame(alice, aggro._id, pod, 'win');

  assert.notEqual(rec, null);
  assert.equal(rec.opponents.length, 5);
  assert.deepEqual(rec.opponents.map((o) => o.name), ['P1', 'P2', 'P3', 'P4', 'P5']);
});

test('a sixth opponent is rejected and no record is created', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const before = await GameRecord.countDocuments();

  await alice.request('POST', '/game-records', {
    deck_id: aggro._id.toString(),
    ...opponentFields([
      { name: 'S1', deck: 'SixDeckOne' },
      { name: 'S2', deck: 'SixDeckTwo' },
      { name: 'S3', deck: 'SixDeckThree' },
      { name: 'S4', deck: 'SixDeckFour' },
      { name: 'S5', deck: 'SixDeckFive' },
      { name: 'S6', deck: 'SixDeckSix' },
    ]),
    result: 'win',
  });

  assert.equal(await GameRecord.countDocuments(), before);
  assert.equal(await GameRecord.findOne({ 'opponents.deck': 'SixDeckOne' }), null);
});

test('a game can be logged with no opponents', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const before = await GameRecord.countDocuments();
  const res = await alice.request('POST', '/game-records', { deck_id: aggro._id.toString(), result: 'draw' });
  assert.equal(res.status, 302);
  assert.equal(await GameRecord.countDocuments(), before + 1);
  const rec = await GameRecord.findOne({ result: 'draw', deck: aggro._id }).sort({ createdAt: -1 }).lean();
  assert.deepEqual(rec.opponents, []);
});

test('a half-filled opponent on quick log comes back to the dashboard with an error', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const before = await GameRecord.countDocuments();
  const res = await alice.request('POST', '/game-records', {
    deck_id: aggro._id.toString(),
    ...opponentFields([{ name: 'OnlyAName', deck: '' }]),
    result: 'win',
  });
  assert.equal(res.status, 400);
  assert.equal(await GameRecord.countDocuments(), before);
  assert.match(res.text, /That game wasn't saved/);
  // What was typed comes back, so nothing has to be re-entered.
  assert.match(res.text, /value="OnlyAName"/);
  assert.match(res.text, new RegExp(`value="${aggro._id}" selected`));
  assert.match(res.text, /value="win" required checked|value="win"[^>]*checked/);
});

test('blank opponent rows are dropped, not rejected', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const res = await alice.request('POST', '/game-records', {
    deck_id: aggro._id.toString(),
    ...opponentFields([{ name: 'Lia', deck: 'BlankRowsDeck' }, { name: '  ', deck: '' }]),
    result: 'win',
  });
  assert.equal(res.status, 302);
  const rec = await GameRecord.findOne({ 'opponents.deck': 'BlankRowsDeck' }).lean();
  assert.deepEqual(rec.opponents, [{ name: 'Lia', deck: 'BlankRowsDeck' }]);
});

test('a game with no opponents renders on match history and the game page', async () => {
  const deck = await Deck.findOne({ name: 'Aggro' });
  const res = await alice.request('POST', '/game-records', { deck_id: deck._id.toString(), result: 'loss' });
  const page = await alice.request('GET', res.location);
  assert.equal(page.status, 200);
  assert.doesNotMatch(page.text, /vs\s*&mdash;/);
  const history = await alice.request('GET', '/game-records');
  assert.equal(history.status, 200);
});

test('match history renders every opponent as "Name (Deck)"', async () => {
  const control = await Deck.findOne({ name: 'Control' });
  await logGame(
    alice,
    control._id,
    [
      { name: 'Nadia', deck: 'HistoryDeckA' },
      { name: 'Omar', deck: 'HistoryDeckB' },
    ],
    'win'
  );

  const res = await alice.request('GET', '/game-records');
  assert.match(res.text, /Nadia \(HistoryDeckA\), Omar \(HistoryDeckB\)/);
});

test('a legacy record with only opponentDeck still renders in match history', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const owner = (await Deck.findById(aggro._id)).owner;
  // Written straight to the collection, bypassing the schema, exactly as it
  // would have been stored before opponents had names.
  await mongoose.connection.collection('gamerecords').insertOne({
    user: owner,
    deck: aggro._id,
    opponentDeck: 'LegacyStorm',
    result: 'win',
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const res = await alice.request('GET', '/game-records');
  assert.equal(res.status, 200);
  assert.match(res.text, /LegacyStorm/);
});

test('editing a legacy record pre-fills its deck and writes the new shape on save', async () => {
  const rec = await GameRecord.findOne({ opponentDeck: 'LegacyStorm' });

  const form = await alice.request('GET', `/game-records/${rec._id}/edit`);
  assert.equal(form.status, 200);
  assert.match(form.text, /LegacyStorm/);

  const aggro = await Deck.findOne({ name: 'Aggro' });
  const put = await alice.request('PUT', `/game-records/${rec._id}`, {
    deck_id: aggro._id.toString(),
    ...opponentFields([{ name: 'Zoe', deck: 'LegacyStorm' }]),
    result: 'win',
  });
  assert.equal(put.status, 302);

  const updated = await GameRecord.findById(rec._id).lean();
  assert.deepEqual(updated.opponents, [{ name: 'Zoe', deck: 'LegacyStorm' }]);
});

test('a user cannot view or edit another user\'s record', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const rec = await logGame(alice, aggro._id, solo('AlicesGame'), 'win');

  const bob = makeClient();
  await bob.request('POST', '/register', { username_input: 'Bob', password_input: 'hunter2hunter' });

  const view = await bob.request('GET', `/game-records/${rec._id}/edit`);
  assert.equal(view.status, 404);

  const put = await bob.request('PUT', `/game-records/${rec._id}`, {
    deck_id: aggro._id.toString(),
    ...opponentFields(solo('Hacked')),
    result: 'loss',
  });
  assert.equal(put.status, 404);

  const unchanged = await GameRecord.findById(rec._id).lean();
  assert.equal(unchanged.opponents[0].deck, 'AlicesGame');
});

test('delete confirmation renders and DELETE removes the record', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const rec = await logGame(alice, aggro._id, solo('DeleteMe'), 'loss');

  const confirm = await alice.request('GET', `/game-records/${rec._id}/delete`);
  assert.equal(confirm.status, 200);
  assert.match(confirm.text, /Delete Game/);
  assert.match(confirm.text, /DeleteMe/);

  const del = await alice.request('DELETE', `/game-records/${rec._id}`);
  assert.equal(del.status, 302);
  assert.equal(del.location, '/game-records');

  const gone = await GameRecord.findById(rec._id).lean();
  assert.equal(gone, null);
});

test('a user cannot delete another user\'s record', async () => {
  const aggro = await Deck.findOne({ name: 'Aggro' });
  const rec = await logGame(alice, aggro._id, solo('DontDeleteMe'), 'win');

  const carol = makeClient();
  await carol.request('POST', '/register', { username_input: 'Carol', password_input: 'hunter2hunter' });

  const del = await carol.request('DELETE', `/game-records/${rec._id}`);
  assert.equal(del.status, 404);

  const stillThere = await GameRecord.findById(rec._id).lean();
  assert.notEqual(stillThere, null);
});

test('filtering by another user\'s deck id is ignored (not leaked/filtered to it)', async () => {
  const dave = makeClient();
  await dave.request('POST', '/register', { username_input: 'Dave', password_input: 'hunter2hunter' });
  await dave.request('POST', '/decks', { name: 'DavesDeck', format: 'Modern', colors: ['B'] });
  const davesDeck = await Deck.findOne({ name: 'DavesDeck' });

  const res = await alice.request('GET', `/game-records?deck=${davesDeck._id}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /Burn/);
  assert.match(res.text, /Tron/);
  assert.match(res.text, /Goblins/);
});

// --- Game page: per-card ratings and notes ---

const CARDS = [
  { scryfallId: 'card-a', name: 'Sol Ring', typeLine: 'Artifact', quantity: 1 },
  { scryfallId: 'card-b', name: 'Cultivate', typeLine: 'Sorcery', quantity: 1 },
];

// A fresh deck of Alice's holding CARDS (seeded directly; no Scryfall calls).
const ratedDeck = async (name, cards = CARDS) => {
  await alice.request('POST', '/decks', { name, format: 'Commander', colors: ['G'] });
  const deck = await Deck.findOne({ name });
  await Deck.updateOne({ _id: deck._id }, { $set: { cards } });
  return deck;
};

test('quick log redirects to the new game page', async () => {
  const deck = await ratedDeck('QuickLogDeck');
  const res = await alice.request('POST', '/game-records', {
    deck_id: deck._id.toString(),
    ...opponentFields(solo('QuickLogOpp')),
    result: 'win',
  });
  assert.equal(res.status, 302);
  assert.match(res.location, /^\/game-records\/[0-9a-f]{24}$/);
  const rec = await GameRecord.findOne({ 'opponents.deck': 'QuickLogOpp' });
  assert.equal(res.location, `/game-records/${rec._id}`);
});

test('game page lists every deck card with rating controls', async () => {
  const deck = await ratedDeck('ListDeck');
  const rec = await logGame(alice, deck._id, solo('ListOpp'), 'win');
  const res = await alice.request('GET', `/game-records/${rec._id}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /Sol Ring/);
  assert.match(res.text, /Cultivate/);
  assert.match(res.text, /name="cards\[card-a\]\[rating\]"/);
  assert.match(res.text, /name="cards\[card-b\]\[note\]"/);
});

test('saving ratings stores only filled rows and redirects back', async () => {
  const deck = await ratedDeck('SaveDeck');
  const rec = await logGame(alice, deck._id, solo('SaveOpp'), 'loss');
  const res = await alice.request('POST', `/game-records/${rec._id}/cards`, {
    'cards[card-a][rating]': 'good',
    'cards[card-a][note]': '',
    'cards[card-b][rating]': '',
    'cards[card-b][note]': '',
  });
  assert.equal(res.status, 302);
  assert.equal(res.location, `/game-records/${rec._id}`);
  const saved = await GameRecord.findById(rec._id).lean();
  assert.deepEqual(saved.cardNotes, [{ scryfallId: 'card-a', name: 'Sol Ring', rating: 'good' }]);
});

test('game page cards open a rating pop-up, and a rated card shows its rating', async () => {
  const deck = await ratedDeck('PopupDeck');
  const rec = await logGame(alice, deck._id, solo('PopupOpp'), 'win');
  await alice.request('POST', `/game-records/${rec._id}/cards`, { 'cards[card-a][rating]': 'good', 'cards[card-a][note]': 'turn one' });

  const res = await alice.request('GET', `/game-records/${rec._id}`);
  assert.match(res.text, /popovertarget="rate-pop-card-a"/);
  const pop = res.text.slice(res.text.indexOf('id="rate-pop-card-a"'));
  assert.match(pop, /name="cards\[card-a\]\[rating\]" value="good"\s+checked/);
  assert.match(pop, /turn one/);
  assert.match(res.text, /class="card-rating card-rating--good"/);
});

test('game page shows the deck as card stacks grouped by type', async () => {
  const deck = await ratedDeck('GameGridDeck');
  const rec = await logGame(alice, deck._id, solo('GameGridOpp'), 'win');
  const res = await alice.request('GET', `/game-records/${rec._id}`);
  assert.match(res.text, /class="deck-builder"/);
  assert.match(res.text, /stack-group__title">Artifacts/);
  assert.match(res.text, /stack-group__title">Sorceries/);
});

test('game page shows a rated card that was cut from the deck', async () => {
  const deck = await ratedDeck('CutDeck');
  const rec = await logGame(alice, deck._id, solo('CutOpp'), 'win');
  await alice.request('POST', `/game-records/${rec._id}/cards`, { 'cards[card-a][rating]': 'replace' });
  await Deck.updateOne({ _id: deck._id }, { $set: { cards: [CARDS[1]] } });

  const res = await alice.request('GET', `/game-records/${rec._id}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /Sol Ring/);
  assert.match(res.text, /stack-group__title">No longer in deck/);

  // Re-saving the page keeps the cut card's verdict.
  await alice.request('POST', `/game-records/${rec._id}/cards`, { 'cards[card-a][rating]': 'replace' });
  const saved = await GameRecord.findById(rec._id).lean();
  assert.deepEqual(saved.cardNotes, [{ scryfallId: 'card-a', name: 'Sol Ring', rating: 'replace' }]);
});

test('game page for a deck with no cards points to Manage Cards', async () => {
  const deck = await ratedDeck('EmptyDeck', []);
  const rec = await logGame(alice, deck._id, solo('EmptyOpp'), 'draw');
  const res = await alice.request('GET', `/game-records/${rec._id}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /No cards in this deck yet/);
  assert.match(res.text, new RegExp(`/decks/${deck._id}/cards`));
});

test('a legacy game without cardNotes renders', async () => {
  const deck = await ratedDeck('LegacyNotesDeck');
  const alices = await GameRecord.findOne({ deck: deck._id }).lean();
  const user = alices?.user ?? (await Deck.findById(deck._id).lean()).owner;
  const { insertedId } = await GameRecord.collection.insertOne({
    user, deck: deck._id, opponents: [{ name: 'Old', deck: 'OldDeck' }], result: 'win',
    createdAt: new Date(), updatedAt: new Date(),
  });
  const res = await alice.request('GET', `/game-records/${insertedId}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /Sol Ring/);
});

test('another user cannot view or save ratings on my game', async () => {
  const deck = await ratedDeck('PrivateDeck');
  const rec = await logGame(alice, deck._id, solo('PrivateOpp'), 'win');
  const erin = makeClient();
  await erin.request('POST', '/register', { username_input: 'Erin', password_input: 'hunter2hunter' });

  const view = await erin.request('GET', `/game-records/${rec._id}`);
  assert.equal(view.status, 404);
  const save = await erin.request('POST', `/game-records/${rec._id}/cards`, { 'cards[card-a][rating]': 'bad' });
  assert.equal(save.status, 404);
  const unchanged = await GameRecord.findById(rec._id).lean();
  assert.deepEqual(unchanged.cardNotes, []);
});

test('changing a game\'s deck clears its card notes', async () => {
  const deck = await ratedDeck('SwitchFromDeck');
  const other = await ratedDeck('SwitchToDeck');
  const rec = await logGame(alice, deck._id, solo('SwitchOpp'), 'win');
  await alice.request('POST', `/game-records/${rec._id}/cards`, { 'cards[card-a][rating]': 'good' });

  await alice.request('PUT', `/game-records/${rec._id}`, {
    deck_id: other._id.toString(),
    ...opponentFields(solo('SwitchOpp')),
    result: 'win',
  });
  const saved = await GameRecord.findById(rec._id).lean();
  assert.equal(saved.deck.toString(), other._id.toString());
  assert.equal(saved.cardNotes.length, 0);
});

test('editing a game without changing its deck keeps its card notes', async () => {
  const deck = await ratedDeck('KeepDeck');
  const rec = await logGame(alice, deck._id, solo('KeepOpp'), 'win');
  await alice.request('POST', `/game-records/${rec._id}/cards`, { 'cards[card-a][rating]': 'good' });

  await alice.request('PUT', `/game-records/${rec._id}`, {
    deck_id: deck._id.toString(),
    ...opponentFields(solo('KeepOpp')),
    result: 'loss',
  });
  const saved = await GameRecord.findById(rec._id).lean();
  assert.equal(saved.result, 'loss');
  assert.equal(saved.cardNotes.length, 1);
});

// --- Deck page: card performance ---

test("a friend viewing my public deck sees the cards but none of my ratings", async () => {
  const deck = await ratedDeck('SharedDeck');
  const g = await logGame(alice, deck._id, solo('SharedOpp'), 'win');
  await alice.request('POST', `/game-records/${g._id}/cards`, { 'cards[card-a][rating]': 'bad', 'cards[card-a][note]': 'secret note' });
  const fran = makeClient();
  await fran.request('POST', '/register', { username_input: 'Fran', password_input: 'hunter2hunter' });
  const res = await fran.request('GET', `/decks/${deck._id}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /Sol Ring/);
  assert.doesNotMatch(res.text, /secret note/);
  assert.doesNotMatch(res.text, /popovertarget="card-pop-/);
  const own = await alice.request('GET', `/decks/${deck._id}`);
  assert.match(own.text, /secret note/);
});

test('deck page card opens a pop-up with its ratings and notes from every game', async () => {
  const deck = await ratedDeck('TallyDeck');
  const g1 = await logGame(alice, deck._id, solo('TallyOpp1'), 'win');
  const g2 = await logGame(alice, deck._id, solo('TallyOpp2'), 'loss');
  await alice.request('POST', `/game-records/${g1._id}/cards`, { 'cards[card-b][rating]': 'replace' });
  await alice.request('POST', `/game-records/${g2._id}/cards`, {
    'cards[card-b][rating]': 'bad',
    'cards[card-b][note]': 'too slow',
  });

  const res = await alice.request('GET', `/decks/${deck._id}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /popovertarget="card-pop-card-b"/);
  const pop = res.text.slice(res.text.indexOf('id="card-pop-card-b"'));
  assert.match(pop, /too slow/);
  assert.match(pop, /1 bad/);
  assert.match(pop, /1 replace/);
  assert.match(pop, new RegExp(`/game-records/${g2._id}`));
});

test('deck page shows a grouped card grid with a stats sidebar', async () => {
  const deck = await ratedDeck('GridDeck');
  await logGame(alice, deck._id, solo('GridOpp'), 'win');
  const res = await alice.request('GET', `/decks/${deck._id}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /class="deck-builder"/);
  assert.match(res.text, /class="stack"/);
  assert.match(res.text, /stack-group__title">Artifacts/);
  assert.match(res.text, /stack-group__title">Sorceries/);
  assert.match(res.text, /Deck size/);
  assert.match(res.text, /Mana curve/);
  assert.match(res.text, /Matchups/);
  assert.match(res.text, /Weekly win rate/);
  assert.match(res.text, /popovertarget="card-pop-card-a"/);
});

test('deck page toolbar switches to a list grouped by mana value', async () => {
  const deck = await ratedDeck('ListViewDeck', [
    { scryfallId: 'lv-a', name: 'Sol Ring', typeLine: 'Artifact', cmc: 1, quantity: 1 },
    { scryfallId: 'lv-b', name: 'Cultivate', typeLine: 'Sorcery', cmc: 3, quantity: 1 },
  ]);
  const res = await alice.request('GET', `/decks/${deck._id}?view=list&group=cmc`);
  assert.equal(res.status, 200);
  assert.match(res.text, /class="decklist"/);
  assert.doesNotMatch(res.text, /class="stack"/);
  assert.match(res.text, /<h3>1 <span>/);
  assert.match(res.text, /<h3>3 <span>/);
  assert.match(res.text, /<option value="list" selected/);
});

test('deck page filter narrows the cards by name', async () => {
  const deck = await ratedDeck('FilterDeck');
  const res = await alice.request('GET', `/decks/${deck._id}?q=sol`);
  assert.match(res.text, /popovertarget="card-pop-card-a"/);
  assert.doesNotMatch(res.text, /popovertarget="card-pop-card-b"/);
  assert.match(res.text, /value="sol"/);
});

test('a game page save with long notes on a big deck is not rejected', async () => {
  // 120 cards, each with a 500-char non-ASCII note: well past express's 100kb default.
  const cards = Array.from({ length: 120 }, (_, i) => ({ scryfallId: `big-${i}`, name: `Card ${i}`, typeLine: 'Creature', quantity: 1 }));
  const deck = await ratedDeck('BigNotesDeck', cards);
  const rec = await logGame(alice, deck._id, solo('BigNotesOpp'), 'win');
  const form = Object.fromEntries(cards.map((c) => [`cards[${c.scryfallId}][note]`, 'é'.repeat(500)]));
  const res = await alice.request('POST', `/game-records/${rec._id}/cards`, form);
  assert.equal(res.status, 302);
  const saved = await GameRecord.findById(rec._id).lean();
  assert.equal(saved.cardNotes.length, 120);
});

// --- CSV export ---
const newPlayer = async (username) => {
  const client = makeClient();
  await client.request('POST', '/register', { username_input: username, password_input: 'hunter2hunter' });
  await client.request('POST', '/decks', { name: `${username}Deck`, format: 'Modern' });
  return { client, deck: await Deck.findOne({ name: `${username}Deck` }) };
};

test('exporting downloads the player\'s own games as CSV', async () => {
  const { client, deck } = await newPlayer('CsvErin');
  const other = await newPlayer('CsvFinn');
  await logGame(client, deck._id, solo('CsvBurn', 'Ana'), 'win');
  await logGame(other.client, other.deck._id, solo('CsvTron'), 'loss');

  const { status, headers, text } = await client.request('GET', '/game-records/export');
  assert.equal(status, 200);
  assert.match(headers.get('content-type'), /^text\/csv/);
  assert.match(headers.get('content-disposition'), /^attachment; filename="game-history\.csv"/);
  assert.match(text, /"CsvErinDeck","Ana \(CsvBurn\)","win"/);
  assert.ok(!text.includes('CsvTron'));
});

test('exporting needs a login', async () => {
  const res = await makeClient().request('GET', '/game-records/export');
  assert.equal(res.status, 302);
});

test('the export follows the page filters', async () => {
  const { client, deck } = await newPlayer('CsvGwen');
  await logGame(client, deck._id, solo('CsvWon'), 'win');
  await logGame(client, deck._id, solo('CsvLost'), 'loss');

  const page = await client.request('GET', '/game-records?result=win');
  assert.ok(page.text.includes('href="/game-records/export?deck=&amp;result=win"'));

  const { text } = await client.request('GET', '/game-records/export?deck=&result=win');
  assert.ok(text.includes('CsvWon'));
  assert.ok(!text.includes('CsvLost'));
});

test('a legacy game exports its old opponent deck', async () => {
  const { client, deck } = await newPlayer('CsvHana');
  await mongoose.connection.collection('gamerecords').insertOne({
    user: deck.owner,
    deck: deck._id,
    opponentDeck: 'CsvLegacy',
    result: 'draw',
    createdAt: new Date(),
  });
  const { text } = await client.request('GET', '/game-records/export');
  assert.match(text, /"CsvLegacy","draw"/);
});

test('an empty history offers no export, and the URL gives just the header', async () => {
  const { client } = await newPlayer('CsvIvo');
  const page = await client.request('GET', '/game-records');
  assert.ok(!page.text.includes('/game-records/export'));
  const { status, text } = await client.request('GET', '/game-records/export');
  assert.equal(status, 200);
  assert.equal(text, '"Date","Deck","Opponents","Result"\r\n');
});

export { makeClient, logGame, opponentFields };
