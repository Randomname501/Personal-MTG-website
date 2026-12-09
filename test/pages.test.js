import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { app } from '../app.js';
import { connectMongo } from '../config/db.js';

let baseUrl;
let server;

const makeClient = () => {
  const cookies = new Map();
  const request = async (method, path, form) => {
    const headers = {};
    if (cookies.size) headers.cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    let body;
    if (form) {
      headers['content-type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(form).toString();
    }
    const res = await fetch(baseUrl + path, { method, headers, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const idx = pair.indexOf('=');
      cookies.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
    return { status: res.status, location: res.headers.get('location'), text: await res.text() };
  };
  return { request };
};

before(async () => {
  process.env.MONGODB_URI = 'mongodb://localhost:27017/mtg_tracker_pages_test';
  await connectMongo();
  await mongoose.connection.dropDatabase();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('/ redirects a logged-out visitor to /login', async () => {
  const res = await makeClient().request('GET', '/');
  assert.equal(res.status, 302);
  assert.equal(res.location, '/login');
});

test('/ redirects a logged-in user to /dashboard', async () => {
  const c = makeClient();
  await c.request('POST', '/register', { username_input: 'Paula', password_input: 'hunter2hunter' });
  const res = await c.request('GET', '/');
  assert.equal(res.status, 302);
  assert.equal(res.location, '/dashboard');
});

test('removed routes 404', async () => {
  const c = makeClient();
  await c.request('POST', '/register', { username_input: 'Quinn', password_input: 'hunter2hunter' });
  for (const path of ['/leaderboard', '/deckLeaderboard', '/decks']) {
    const res = await c.request('GET', path);
    assert.equal(res.status, 404, path);
  }
});

test('nav has no leaderboard or browse links', async () => {
  const c = makeClient();
  await c.request('POST', '/register', { username_input: 'Rory', password_input: 'hunter2hunter' });
  const res = await c.request('GET', '/dashboard');
  assert.equal(res.status, 200);
  assert.doesNotMatch(res.text, /Leaderboard|Browse Decks/);
});
