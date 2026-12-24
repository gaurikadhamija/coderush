'use strict';
process.env.DB_MODE = 'memory';
process.env.NODE_ENV = 'test';
process.env.AUTH_RATE_LIMIT = '3';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const Module = require('node:module');

// Stub firebase-admin so firebaseLogin can be tested without network access or credentials.
let nextDecodedToken = null;
const realLoad = Module._load;
Module._load = function patched(request, ...rest) {
  if (request === 'firebase-admin/app') return { initializeApp() {}, getApps: () => [{}] };
  if (request === 'firebase-admin/auth') {
    return {
      getAuth: () => ({
        verifyIdToken: async () => {
          if (!nextDecodedToken) throw new Error('bad token');
          return nextDecodedToken;
        },
      }),
    };
  }
  return realLoad.call(this, request, ...rest);
};

const app = require('../src/app');
const authService = require('../src/services/auth.service');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}/api/v1` }));
  });
}

async function reqJson(baseUrl, path, { method = 'GET', token = null, body, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})), headers: res.headers };
}

async function loginAs(baseUrl, email) {
  const res = await reqJson(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email, password: process.env.DEMO_PASSWORD || 'Demo@12345' },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data.token;
}

test('firebase login requires a verified email and never signs into admin accounts', async () => {
  nextDecodedToken = { uid: 'u1', email: 'farmer@agrisettlex.demo', email_verified: false };
  await assert.rejects(authService.firebaseLogin({ idToken: 'x'.repeat(20) }), (e) => e.status === 403);

  nextDecodedToken = { uid: 'u2', email: 'admin@agrisettlex.demo', email_verified: true };
  await assert.rejects(authService.firebaseLogin({ idToken: 'x'.repeat(20) }), (e) => e.status === 403);

  nextDecodedToken = { uid: 'u3', email: 'fresh.user@example.com', email_verified: true, name: 'Fresh User' };
  const ok = await authService.firebaseLogin({ idToken: 'x'.repeat(20) });
  assert.equal(ok.user.role, 'farmer');
  assert.ok(ok.token);
});

test('agreement lifecycle: only the farmer accepts, once, and stock is decremented without overselling', async (t) => {
  const { server, baseUrl } = await startServer();
  t.after(() => server.close());

  const farmer = await loginAs(baseUrl, 'farmer@agrisettlex.demo');
  const buyer = await loginAs(baseUrl, 'buyer@agrisettlex.demo');

  const listing = await reqJson(baseUrl, '/listings', {
    method: 'POST',
    token: farmer,
    body: { cropName: 'Test Rice', quantity: 60, expectedPrice: 3000 },
  });
  assert.equal(listing.status, 201);
  const listingId = listing.data.item.listing_id;

  const mk = (quantity) =>
    reqJson(baseUrl, '/agreements', { method: 'POST', token: buyer, body: { listingId, quantity } });

  // more than the lot holds
  assert.equal((await mk(100)).status, 400);

  const a = await mk(40);
  const b = await mk(40);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  const idA = a.data.item.agreement_id;
  const idB = b.data.item.agreement_id;

  // the new shipment must not be pre-assigned to a hardcoded transporter
  const ships = await reqJson(baseUrl, '/shipments', { token: await loginAs(baseUrl, 'admin@agrisettlex.demo') });
  const shp = ships.data.items.find((s) => Number(s.agreement_id) === Number(idA));
  assert.ok(shp, 'shipment created');
  assert.equal(shp.transporter_id, null);

  // buyer (the proposer) cannot accept their own agreement
  assert.equal((await reqJson(baseUrl, `/agreements/${idA}/accept`, { method: 'POST', token: buyer, body: {} })).status, 403);

  // a different farmer cannot accept it either
  const reg = await reqJson(baseUrl, '/auth/register', {
    method: 'POST',
    body: { fullName: 'Other Farmer', email: 'other.farmer@example.com', password: 'LongEnoughPass1', role: 'farmer' },
  });
  assert.equal(reg.status, 201);
  assert.equal((await reqJson(baseUrl, `/agreements/${idA}/accept`, { method: 'POST', token: reg.data.token, body: {} })).status, 403);

  // owner farmer accepts: 60 - 40 = 20 left
  const acc = await reqJson(baseUrl, `/agreements/${idA}/accept`, { method: 'POST', token: farmer, body: {} });
  assert.equal(acc.status, 200);
  const afterA = await reqJson(baseUrl, `/listings/${listingId}`, { token: farmer });
  assert.equal(Number(afterA.data.item.quantity), 20);

  // accepting twice is rejected and does not decrement again
  assert.equal((await reqJson(baseUrl, `/agreements/${idA}/accept`, { method: 'POST', token: farmer, body: {} })).status, 409);
  const stillA = await reqJson(baseUrl, `/listings/${listingId}`, { token: farmer });
  assert.equal(Number(stillA.data.item.quantity), 20);

  // second pending agreement (40) no longer fits in the remaining 20: rejected, stays pending
  assert.equal((await reqJson(baseUrl, `/agreements/${idB}/accept`, { method: 'POST', token: farmer, body: {} })).status, 409);
  const list = await reqJson(baseUrl, '/agreements', { token: farmer });
  assert.equal(list.data.items.find((x) => Number(x.agreement_id) === Number(idB)).status, 'pending');
});

test('shipments start unassigned; the first transporter to update one claims it', async (t) => {
  const { server, baseUrl } = await startServer();
  t.after(() => server.close());

  const farmer = await loginAs(baseUrl, 'farmer@agrisettlex.demo');
  const buyer = await loginAs(baseUrl, 'buyer@agrisettlex.demo');
  const t1 = await loginAs(baseUrl, 'transporter@agrisettlex.demo');
  const reg = await reqJson(baseUrl, '/auth/register', {
    method: 'POST',
    body: { fullName: 'Second Transporter', email: 'second.transporter@example.com', password: 'LongEnoughPass1', role: 'transporter' },
  });
  const t2 = reg.data.token;

  const listing = await reqJson(baseUrl, '/listings', { method: 'POST', token: farmer, body: { cropName: 'Ship Barley', quantity: 30, expectedPrice: 700 } });
  const agr = await reqJson(baseUrl, '/agreements', { method: 'POST', token: buyer, body: { listingId: listing.data.item.listing_id, quantity: 5 } });
  const agrId = agr.data.item.agreement_id;

  const find = async (token) =>
    (await reqJson(baseUrl, '/shipments', { token })).data.items.find((s) => Number(s.agreement_id) === Number(agrId));
  const shp = await find(t1);
  assert.ok(shp, 'unassigned shipment is visible to transporters');
  assert.equal(shp.transporter_id, null);

  const upd = await reqJson(baseUrl, `/shipments/${shp.shipment_id}/status`, { method: 'POST', token: t1, body: { status: 'dispatched' } });
  assert.equal(upd.status, 200);
  assert.equal((await find(t1)).transporter_id !== null, true);

  // now assigned: other transporters no longer see it and cannot update it
  assert.equal(await find(t2), undefined);
  assert.equal((await reqJson(baseUrl, `/shipments/${shp.shipment_id}/status`, { method: 'POST', token: t2, body: { status: 'in_transit' } })).status, 403);
});

test('CORS only echoes allowed origins', async (t) => {
  const { server, baseUrl } = await startServer();
  t.after(() => server.close());

  const evil = await reqJson(baseUrl, '/auth/me', { headers: { Origin: 'http://evil.example' } });
  assert.equal(evil.headers.get('access-control-allow-origin'), null);

  const good = await reqJson(baseUrl, '/auth/me', { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(good.headers.get('access-control-allow-origin'), 'http://localhost:5173');
});

test('auth endpoints rate-limit repeated failed logins (keep this test last)', async (t) => {
  const { server, baseUrl } = await startServer();
  t.after(() => server.close());
  const attempt = () =>
    reqJson(baseUrl, '/auth/login', { method: 'POST', body: { email: 'farmer@agrisettlex.demo', password: 'wrong-password' } });
  const statuses = [];
  for (let i = 0; i < 5; i += 1) statuses.push((await attempt()).status);
  assert.deepEqual(statuses.slice(0, 3), [401, 401, 401]);
  assert.equal(statuses[3], 429);
});
