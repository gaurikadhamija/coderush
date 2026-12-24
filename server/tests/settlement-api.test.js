'use strict';
process.env.DB_MODE = 'memory';
process.env.NODE_ENV = 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}/api/v1` });
    });
  });
}

async function reqJson(baseUrl, path, { method = 'GET', token = null, body = undefined } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function loginAs(baseUrl, email, password = process.env.DEMO_PASSWORD || 'Demo@12345') {
  const res = await reqJson(baseUrl, '/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
  assert.ok(res.data.token, 'JWT token missing');
  return res.data.token;
}

test('Smart Settlement full-stack API lifecycle, validation, RBAC, duplicate prevention, netting, and batch reservation', async (t) => {
  const { server, baseUrl } = await startServer();
  t.after(() => server.close());

  // 1. Unauthenticated access must fail with 401
  const unauthObls = await reqJson(baseUrl, '/settlements/obligations');
  assert.equal(unauthObls.status, 401);
  const unauthCreate = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    body: { debtorId: 6, creditorId: 5, amount: 1000 },
  });
  assert.equal(unauthCreate.status, 401);
  const unauthCalc = await reqJson(baseUrl, '/settlements/calculate', { method: 'POST', body: { currency: 'INR' } });
  assert.equal(unauthCalc.status, 401);

  const adminToken = await loginAs(baseUrl, 'admin@agrisettlex.demo');
  const farmerToken = await loginAs(baseUrl, 'farmer@agrisettlex.demo');
  const financierToken = await loginAs(baseUrl, 'financier@agrisettlex.demo');

  // 2. Safe participant directory lookup (no email/phone/password_hash)
  const parts = await reqJson(baseUrl, '/settlements/participants', { token: farmerToken });
  assert.equal(parts.status, 200);
  assert.ok(parts.data.items.length >= 4);
  for (const p of parts.data.items) {
    assert.ok(p.user_id && p.name && p.role);
    assert.equal(p.password_hash, undefined);
    assert.equal(p.email, undefined);
    assert.equal(p.phone, undefined);
  }

  // 3. Initial seeded netting calculation verifies circular cancellation & excludes pending OBL-4
  const initialCalc = await reqJson(baseUrl, '/settlements/calculate', {
    method: 'POST',
    token: adminToken,
    body: { currency: 'INR' },
  });
  assert.equal(initialCalc.status, 200);
  assert.equal(initialCalc.data.grossAmount, '195000.00');
  assert.equal(initialCalc.data.netAmount, '111000.00');
  assert.equal(initialCalc.data.savingsAmount, '84000.00');
  assert.equal(initialCalc.data.includedCount, 3);
  assert.equal(initialCalc.data.excludedUnverifiedCount, 1);

  // 4. Invalid participant selection & same debtor/creditor
  const badParty1 = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: adminToken,
    body: { debtorId: 99999, creditorId: 5, amount: 5000, currency: 'INR', obligationType: 'freight_fee' },
  });
  assert.equal(badParty1.status, 400);

  const sameParty = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: adminToken,
    body: { debtorId: 5, creditorId: 5, amount: 5000, currency: 'INR', obligationType: 'freight_fee' },
  });
  assert.equal(sameParty.status, 400);

  // 5. Invalid amounts, currency, obligationType, dueDate
  for (const badAmt of [0, -250, 'abc', 10.123, 2_000_000_000]) {
    const r = await reqJson(baseUrl, '/settlements/obligations', {
      method: 'POST',
      token: adminToken,
      body: { debtorId: 6, creditorId: 5, amount: badAmt, currency: 'INR', obligationType: 'freight_fee' },
    });
    assert.equal(r.status, 400, `Expected 400 for amount=${badAmt}, got ${r.status}`);
  }
  const badCurr = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: adminToken,
    body: { debtorId: 6, creditorId: 5, amount: 500, currency: 'EUR', obligationType: 'freight_fee' },
  });
  assert.equal(badCurr.status, 400);

  const badType = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: adminToken,
    body: { debtorId: 6, creditorId: 5, amount: 500, currency: 'INR', obligationType: 'crypto_tip' },
  });
  assert.equal(badType.status, 400);

  const badDate = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: adminToken,
    body: { debtorId: 6, creditorId: 5, amount: 500, currency: 'INR', obligationType: 'freight_fee', dueDate: '2026-02-30' },
  });
  assert.equal(badDate.status, 400);

  // 6. RBAC: farmer cannot create obligation between two other users (6 & 7)
  const forbiddenCreate = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: farmerToken,
    body: { debtorId: 6, creditorId: 7, amount: 5000, currency: 'INR', obligationType: 'freight_fee' },
  });
  assert.equal(forbiddenCreate.status, 403);

  // 7. Farmer CAN create obligation involving self (user 5), but autoVerify is forced false
  const farmerCreate = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: farmerToken,
    body: {
      debtorId: 5,
      creditorId: 9,
      amount: 12000,
      currency: 'INR',
      obligationType: 'storage_fee',
      dueDate: '2026-12-28',
      referenceCode: 'STR-TEST-101',
      autoVerify: true,
    },
  });
  assert.equal(farmerCreate.status, 201);
  assert.equal(farmerCreate.data.item.status, 'pending');
  assert.equal(farmerCreate.data.item.verified, false);
  const newOblId = farmerCreate.data.item.obligation_id;

  // 8. Persistence check across GET request
  const listAfter = await reqJson(baseUrl, '/settlements/obligations', { token: adminToken });
  assert.equal(listAfter.status, 200);
  assert.ok(listAfter.data.items.some((o) => o.obligation_id === newOblId && o.reference_code === 'STR-TEST-101'));

  // 9. Duplicate prevention returns 409
  const dupRes = await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: farmerToken,
    body: {
      debtorId: 5,
      creditorId: 9,
      amount: 12000,
      currency: 'INR',
      obligationType: 'storage_fee',
      dueDate: '2026-12-28',
      referenceCode: 'str-test-101',
    },
  });
  assert.equal(dupRes.status, 409);

  // 10. RBAC: farmer cannot verify or create settlement batch
  const farmerVerify = await reqJson(baseUrl, `/settlements/obligations/${newOblId}/verify`, {
    method: 'POST',
    token: farmerToken,
  });
  assert.equal(farmerVerify.status, 403);
  const farmerBatch = await reqJson(baseUrl, '/settlements/batches', {
    method: 'POST',
    token: farmerToken,
    body: { currency: 'INR' },
  });
  assert.equal(farmerBatch.status, 403);

  // 11. Financier verifies the new obligation -> now included in netting!
  const verifyRes = await reqJson(baseUrl, `/settlements/obligations/${newOblId}/verify`, {
    method: 'POST',
    token: financierToken,
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.item.verified, true);

  const calcAfterVerify = await reqJson(baseUrl, '/settlements/calculate', {
    method: 'POST',
    token: financierToken,
    body: { currency: 'INR' },
  });
  assert.equal(calcAfterVerify.status, 200);
  assert.equal(calcAfterVerify.data.grossAmount, '207000.00');
  assert.equal(calcAfterVerify.data.includedCount, 4);

  // 12. Create a settlement batch -> reserves the 4 verified obligations
  const batchRes = await reqJson(baseUrl, '/settlements/batches', {
    method: 'POST',
    token: financierToken,
    body: { currency: 'INR' },
  });
  assert.equal(batchRes.status, 201);
  assert.equal(batchRes.data.reservedObligationIds.length, 4);
  const batchId = batchRes.data.item.batch_id;

  // 13. Double-inclusion prevention: creating another batch with no new unreserved verified obligations returns 409
  const secondBatch = await reqJson(baseUrl, '/settlements/batches', {
    method: 'POST',
    token: adminToken,
    body: { currency: 'INR' },
  });
  assert.equal(secondBatch.status, 409);

  // Calculation also excludes reserved obligations now
  const calcWhileReserved = await reqJson(baseUrl, '/settlements/calculate', {
    method: 'POST',
    token: adminToken,
    body: { currency: 'INR' },
  });
  assert.equal(calcWhileReserved.data.includedCount, 0);
  assert.equal(calcWhileReserved.data.excludedReservedCount, 4);

  // 14. Existing approve + complete batch workflow works & marks reserved obligations as settled
  const approveRes = await reqJson(baseUrl, `/settlements/batches/${batchId}/approve`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.item.status, 'approved');

  const completeRes = await reqJson(baseUrl, `/settlements/batches/${batchId}/complete`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(completeRes.status, 200);
  assert.equal(completeRes.data.item.status, 'completed');

  const postCompleteCalc = await reqJson(baseUrl, '/settlements/calculate', {
    method: 'POST',
    token: adminToken,
    body: { currency: 'INR' },
  });
  assert.equal(postCompleteCalc.data.includedCount, 0);
  assert.equal(postCompleteCalc.data.excludedSettledCount, 4);
  assert.equal(postCompleteCalc.data.excludedUnverifiedCount, 1);

  // 15. Re-verifying a settled obligation must be rejected with 409
  const reverifySettled = await reqJson(baseUrl, `/settlements/obligations/${newOblId}/verify`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(reverifySettled.status, 409);

  // 16. Verify circular netting exactness in USD (isolated currency bucket)
  await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: adminToken,
    body: { debtorId: 5, creditorId: 6, amount: 10000, currency: 'USD', obligationType: 'invoice_payable', autoVerify: true },
  });
  await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: adminToken,
    body: { debtorId: 6, creditorId: 7, amount: 8000, currency: 'USD', obligationType: 'freight_fee', autoVerify: true },
  });
  await reqJson(baseUrl, '/settlements/obligations', {
    method: 'POST',
    token: adminToken,
    body: { debtorId: 7, creditorId: 5, amount: 5000, currency: 'USD', obligationType: 'advance_repayment', autoVerify: true },
  });
  const usdCalc = await reqJson(baseUrl, '/settlements/calculate', {
    method: 'POST',
    token: adminToken,
    body: { currency: 'USD' },
  });
  assert.equal(usdCalc.status, 200);
  assert.equal(usdCalc.data.grossAmount, '23000.00');
  assert.equal(usdCalc.data.netAmount, '8000.00');
  assert.equal(usdCalc.data.savingsAmount, '15000.00');
  const actualTransfers = usdCalc.data.transfers
    .map((x) => ({ from: x.from, to: x.to, amount: x.amount }))
    .sort((a, b) => a.from - b.from || a.to - b.to);
  assert.deepEqual(actualTransfers, [
    { from: 5, to: 6, amount: '5000.00' },
    { from: 6, to: 7, amount: '3000.00' },
  ]);
});
