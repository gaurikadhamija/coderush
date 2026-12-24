'use strict';
const crypto = require('node:crypto');

function sha256Buffer(buffer) {
  return '0x' + crypto.createHash('sha256').update(buffer).digest('hex');
}

function sha256Text(value) {
  return sha256Buffer(Buffer.from(String(value), 'utf8'));
}

function canonicalize(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] !== undefined) {
      sorted[key] = canonicalize(value[key]);
    }
  }
  return sorted;
}

function canonicalEventPayload({ entityType, entityId, eventType, actor, details = {} }) {
  return JSON.stringify(
    canonicalize({
      entityType: String(entityType),
      entityId: String(entityId),
      eventType: String(eventType),
      actor: String(actor),
      details: details && typeof details === 'object' ? details : {},
    })
  );
}

function hashWorkflowEvent(params) {
  return sha256Text(canonicalEventPayload(params));
}

module.exports = {
  sha256Buffer,
  sha256Text,
  canonicalize,
  canonicalEventPayload,
  hashWorkflowEvent,
};
