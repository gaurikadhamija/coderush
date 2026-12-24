'use strict';
process.env.DB_MODE = 'memory';
process.env.NODE_ENV = 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const app = require('../src/app');
const env = require('../src/config/env');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}/api/v1` }));
  });
}

async function api(baseUrl, p, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${p}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function login(baseUrl, email) {
  const r = await api(baseUrl, '/auth/login', { method: 'POST', body: { email, password: process.env.DEMO_PASSWORD || 'Demo@12345' } });
  assert.equal(r.status, 200);
  return r.data.token;
}

function upload(baseUrl, token, fields, content) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) fd.append(k, v);
  fd.append('document', new Blob([content], { type: 'text/plain' }), 'inv.txt');
  return fetch(`${baseUrl}/invoices`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd }).then(
    async (res) => ({ status: res.status, data: await res.json().catch(() => ({})) })
  );
}

test('invoice upload: agreementId required, accepted agreement only, duplicates blocked, no cross-user leak', async (t) => {
  const { server, baseUrl } = await startServer();
  const before = new Set(fs.existsSync(env.uploadDir) ? fs.readdirSync(env.uploadDir) : []);
  t.after(() => {
    server.close();
    for (const f of fs.existsSync(env.uploadDir) ? fs.readdirSync(env.uploadDir) : []) {
      if (!before.has(f)) fs.unlinkSync(path.join(env.uploadDir, f));
    }
  });

  const farmer = await login(baseUrl, 'farmer@agrisettlex.demo');
  const buyer = await login(baseUrl, 'buyer@agrisettlex.demo');
  const admin = await login(baseUrl, 'admin@agrisettlex.demo');

  const listing = await api(baseUrl, '/listings', { method: 'POST', token: farmer, body: { cropName: 'Inv Maize', quantity: 100, expectedPrice: 1000 } });
  const listingId = listing.data.item.listing_id;
  const agr = await api(baseUrl, '/agreements', { method: 'POST', token: buyer, body: { listingId, quantity: 10 } });
  const agrId = agr.data.item.agreement_id;

  // missing agreementId -> 400 (no silent default to agreement 1)
  const missing = await upload(baseUrl, farmer, { invoiceNumber: 'INV-T-1', amount: '100' }, 'doc-a');
  assert.equal(missing.status, 400);

  // agreement still pending -> 409
  const pending = await upload(baseUrl, farmer, { agreementId: String(agrId), invoiceNumber: 'INV-T-1', amount: '100' }, 'doc-a');
  assert.equal(pending.status, 409);

  assert.equal((await api(baseUrl, `/agreements/${agrId}/accept`, { method: 'POST', token: farmer, body: {} })).status, 200);

  // first upload ok
  const ok = await upload(baseUrl, farmer, { agreementId: `AGR-${agrId}`, invoiceNumber: 'INV-T-1', amount: '100', autoAnchor: 'false' }, 'doc-a');
  assert.equal(ok.status, 201, JSON.stringify(ok.data));

  // same invoice number, different file -> 409 and reveals the caller's own record
  const sameNumber = await upload(baseUrl, farmer, { agreementId: String(agrId), invoiceNumber: 'INV-T-1', amount: '100', autoAnchor: 'false' }, 'doc-b');
  assert.equal(sameNumber.status, 409);
  assert.ok(sameNumber.data.duplicateOf);

  // same file, different number -> 409
  const sameFile = await upload(baseUrl, farmer, { agreementId: String(agrId), invoiceNumber: 'INV-T-2', amount: '100', autoAnchor: 'false' }, 'doc-a');
  assert.equal(sameFile.status, 409);

  // another issuer (admin) re-uploading the same file is blocked but learns nothing about the original
  const crossUser = await upload(baseUrl, admin, { agreementId: String(agrId), invoiceNumber: 'INV-T-3', amount: '100', autoAnchor: 'false' }, 'doc-a');
  assert.equal(crossUser.status, 409);
  assert.equal(crossUser.data.duplicateOf, undefined);
});

test('concurrent identical uploads: exactly one succeeds (unique index guard)', async (t) => {
  const { server, baseUrl } = await startServer();
  const before = new Set(fs.existsSync(env.uploadDir) ? fs.readdirSync(env.uploadDir) : []);
  t.after(() => {
    server.close();
    for (const f of fs.existsSync(env.uploadDir) ? fs.readdirSync(env.uploadDir) : []) {
      if (!before.has(f)) fs.unlinkSync(path.join(env.uploadDir, f));
    }
  });

  const farmer = await login(baseUrl, 'farmer@agrisettlex.demo');
  const buyer = await login(baseUrl, 'buyer@agrisettlex.demo');
  const listing = await api(baseUrl, '/listings', { method: 'POST', token: farmer, body: { cropName: 'Race Corn', quantity: 50, expectedPrice: 900 } });
  const agr = await api(baseUrl, '/agreements', { method: 'POST', token: buyer, body: { listingId: listing.data.item.listing_id, quantity: 5 } });
  const agrId = agr.data.item.agreement_id;
  await api(baseUrl, `/agreements/${agrId}/accept`, { method: 'POST', token: farmer, body: {} });

  const fields = { agreementId: String(agrId), invoiceNumber: 'INV-RACE-1', amount: '50', autoAnchor: 'false' };
  const results = await Promise.all(Array.from({ length: 5 }, () => upload(baseUrl, farmer, fields, 'race-doc')));
  const statuses = results.map((r) => r.status).sort();
  assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
});
