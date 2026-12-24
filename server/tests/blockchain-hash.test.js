const test = require('node:test');
const assert = require('node:assert/strict');
const { sha256Text, sha256Buffer } = require('../src/services/hash.service');

test('workflow fingerprints are deterministic 32-byte SHA-256 values', () => {
  const first = sha256Text('agrisettlex:invoice:123:ACCEPTED');
  const second = sha256Text('agrisettlex:invoice:123:ACCEPTED');
  assert.equal(first, second);
  assert.match(first, /^0x[0-9a-f]{64}$/);
});

test('document fingerprints change when document bytes change', () => {
  const first = sha256Buffer(Buffer.from('invoice version 1'));
  const second = sha256Buffer(Buffer.from('invoice version 2'));
  assert.match(first, /^0x[0-9a-f]{64}$/);
  assert.notEqual(first, second);
});
