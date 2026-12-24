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
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  fd.append('document', new Blob([content], { type: 'text/plain' }), 'inv.txt');
  return fetch(`${baseUrl}/invoices`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd }).then(
    async (res) => ({ status: res.status, data: await res.json().catch(() => ({})) })
  );
}

test('blockchain anchor/attest endpoints enforce ownership, entity rules and server-side hashes', async (t) => {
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
  const transporter = await login(baseUrl, 'transporter@agrisettlex.demo');
  const insurer = await login(baseUrl, 'insurer@agrisettlex.demo');

  const listing = await api(baseUrl, '/listings', { method: 'POST', token: farmer, body: { cropName: 'Chain Oats', quantity: 40, expectedPrice: 500 } });
  const agr = await api(baseUrl, '/agreements', { method: 'POST', token: buyer, body: { listingId: listing.data.item.listing_id, quantity: 5 } });
  const agrId = agr.data.item.agreement_id;

  // --- /anchor
  // only farmer/admin may call it at all
  assert.equal((await api(baseUrl, '/blockchain/anchor', { method: 'POST', token: buyer, body: { entityType: 'invoice', entityId: 'X' } })).status, 403);
  assert.equal((await api(baseUrl, '/blockchain/anchor', { method: 'POST', token: insurer, body: { entityType: 'invoice', entityId: 'X' } })).status, 403);
  // arbitrary hashes / non-invoice entities are rejected
  const junk = '0x' + 'ab'.repeat(32);
  assert.equal((await api(baseUrl, '/blockchain/anchor', { method: 'POST', token: farmer, body: { entityType: 'agreement', entityId: 'AGR-1', documentHash: junk } })).status, 400);
  assert.equal((await api(baseUrl, '/blockchain/anchor', { method: 'POST', token: farmer, body: { entityType: 'invoice', entityId: 'NOPE-1', documentHash: junk } })).status, 404);

  await api(baseUrl, `/agreements/${agrId}/accept`, { method: 'POST', token: farmer, body: {} });
  const up = await upload(baseUrl, farmer, { agreementId: String(agrId), invoiceNumber: 'INV-CHAIN-1', amount: '10', autoAnchor: 'false' }, 'chain-doc');
  assert.equal(up.status, 201);

  // a hash that is not the stored fingerprint is refused even for the owner
  assert.equal((await api(baseUrl, '/blockchain/anchor', { method: 'POST', token: farmer, body: { entityType: 'invoice', entityId: 'INV-CHAIN-1', documentHash: junk } })).status, 400);

  // --- /events
  const ev = (token, body) => api(baseUrl, '/blockchain/events', { method: 'POST', token, body });
  const notAuthzError = (r) => ![400, 403, 404, 409].includes(r.status); // chain itself may be offline in this test env

  // outsider cannot attest someone else's agreement
  assert.equal((await ev(insurer, { entityType: 'agreement', entityId: `AGR-${agrId}`, eventType: 'AGREEMENT_ACCEPTED' })).status, 403);
  assert.equal((await ev(transporter, { entityType: 'agreement', entityId: `AGR-${agrId}`, eventType: 'AGREEMENT_ACCEPTED' })).status, 403);
  // invalid combos / unknown records
  assert.equal((await ev(buyer, { entityType: 'agreement', entityId: `AGR-${agrId}`, eventType: 'INVOICE_ACCEPTED' })).status, 400);
  assert.equal((await ev(buyer, { entityType: 'bogus', entityId: '1', eventType: 'X' })).status, 400);
  assert.equal((await ev(buyer, { entityType: 'agreement', entityId: 'AGR-99999', eventType: 'AGREEMENT_ACCEPTED' })).status, 404);
  // settlement/dispute attestations are admin-only
  assert.equal((await ev(farmer, { entityType: 'settlement_batch', entityId: 'SET-1', eventType: 'SETTLEMENT_COMPLETED' })).status, 403);
  // a false claim is refused: the invoice has not been accepted by the buyer
  assert.equal((await ev(farmer, { entityType: 'invoice', entityId: 'INV-CHAIN-1', eventType: 'INVOICE_ACCEPTED' })).status, 409);
  // participants pass the authorization layer
  assert.ok(notAuthzError(await ev(buyer, { entityType: 'agreement', entityId: `AGR-${agrId}`, eventType: 'AGREEMENT_ACCEPTED' })));
  assert.ok(notAuthzError(await ev(farmer, { entityType: 'agreement', entityId: `AGR-${agrId}`, eventType: 'DELIVERY_CONFIRMED' })));
  // the unaccepted-agreement guard
  const pendingAgr = await api(baseUrl, '/agreements', { method: 'POST', token: buyer, body: { listingId: listing.data.item.listing_id, quantity: 1 } });
  assert.equal((await ev(buyer, { entityType: 'agreement', entityId: `AGR-${pendingAgr.data.item.agreement_id}`, eventType: 'AGREEMENT_ACCEPTED' })).status, 409);
});
