'use strict';
// Who may anchor / attest what on the blockchain registry.
// Hashes and attestations are permanent, so the server decides what is anchored and by whom;
// the client only names the record.

const db = require('../config/db');
const HttpError = require('../utils/http-error');

// entityType -> event types that may be attested manually.
const EVENT_TYPES = Object.freeze({
  agreement: ['AGREEMENT_ACCEPTED', 'DELIVERY_CONFIRMED'],
  shipment: ['SHIPMENT_DISPATCHED', 'SHIPMENT_IN_TRANSIT', 'SHIPMENT_DELIVERED'],
  invoice: ['INVOICE_ACCEPTED', 'INVOICE_DISPUTED', 'INVOICE_REJECTED'],
  settlement_batch: ['SETTLEMENT_BATCH_CREATED', 'SETTLEMENT_APPROVED', 'SETTLEMENT_PARTICIPANT_APPROVED', 'SETTLEMENT_COMPLETED'],
  dispute: ['DISPUTE_RAISED', 'DISPUTE_RESOLVED'],
});
// These have no per-participant record to check against here, so only admins may attest them manually
// (the app already records them automatically from the real workflow).
const ADMIN_ONLY_ENTITIES = new Set(['settlement_batch', 'dispute']);

const sameUser = (a, b) => a != null && b != null && Number(a) === Number(b);

async function findInvoice(rawId) {
  const raw = String(rawId || '').trim();
  const num = Number(raw);
  const { rows } = await db.query(
    'SELECT i.*, a.buyer_id FROM invoices i JOIN agreements a ON a.agreement_id=i.agreement_id WHERE i.invoice_id = ? OR i.invoice_number = ?',
    [Number.isFinite(num) ? num : -1, raw]
  );
  return rows;
}

// Returns the invoice the user is allowed to anchor (issuer or admin), or throws.
async function requireAnchorableInvoice(user, rawId) {
  const rows = await findInvoice(rawId);
  if (!rows.length) throw new HttpError(404, 'Invoice not found.');
  const inv = rows.find((r) => user.role === 'admin' || sameUser(r.issuer_id, user.sub));
  if (!inv) throw new HttpError(403, 'You can only anchor invoices you issued.');
  if (!inv.document_hash) throw new HttpError(409, 'This invoice has no stored document fingerprint to anchor.');
  return inv;
}

// Throws unless `user` may attest `eventType` for the named record.
async function assertCanAttest(user, entityType, rawId, eventType) {
  const allowed = EVENT_TYPES[entityType];
  if (!allowed) throw new HttpError(400, `entityType must be one of: ${Object.keys(EVENT_TYPES).join(', ')}.`);
  if (!allowed.includes(eventType)) {
    throw new HttpError(400, `eventType ${eventType || '(none)'} is not valid for a ${entityType}. Allowed: ${allowed.join(', ')}.`);
  }
  if (user.role === 'admin' && ADMIN_ONLY_ENTITIES.has(entityType)) return;
  if (ADMIN_ONLY_ENTITIES.has(entityType)) {
    throw new HttpError(403, `Only administrators can manually attest ${entityType} events.`);
  }

  const raw = String(rawId || '').trim();
  const isAdmin = user.role === 'admin';

  if (entityType === 'agreement') {
    const id = Number(raw.replace(/^AGR-/i, ''));
    const { rows } = await db.query('SELECT * FROM agreements WHERE agreement_id = ?', [Number.isInteger(id) ? id : -1]);
    const agr = rows[0];
    if (!agr) throw new HttpError(404, 'Agreement not found.');
    if (!isAdmin && !sameUser(agr.farmer_id, user.sub) && !sameUser(agr.buyer_id, user.sub)) {
      throw new HttpError(403, 'You are not a participant in this agreement.');
    }
    // Do not let anyone put a false claim on a permanent ledger.
    if (eventType === 'AGREEMENT_ACCEPTED' && !['approved', 'active'].includes(String(agr.status).toLowerCase())) {
      throw new HttpError(409, 'This agreement has not been accepted yet.');
    }
    return;
  }

  if (entityType === 'shipment') {
    const num = Number(raw.replace(/^SHP-/i, ''));
    const { rows } = await db.query(
      `SELECT s.*, a.buyer_id, a.farmer_id
       FROM shipments s
       JOIN agreements a ON a.agreement_id=s.agreement_id
       WHERE s.shipment_id = ? OR s.tracking_reference = ?`,
      [Number.isFinite(num) ? num : -1, raw]
    );
    const shp = rows[0];
    if (!shp) throw new HttpError(404, 'Shipment not found.');
    const involved =
      isAdmin ||
      user.role === 'warehouse' ||
      sameUser(shp.farmer_id, user.sub) ||
      sameUser(shp.buyer_id, user.sub) ||
      sameUser(shp.transporter_id, user.sub);
    if (!involved) throw new HttpError(403, 'You are not involved in this shipment.');
    return;
  }

  // invoice
  const rows = await findInvoice(raw);
  if (!rows.length) throw new HttpError(404, 'Invoice not found.');
  const inv = rows.find((r) => isAdmin || sameUser(r.issuer_id, user.sub) || sameUser(r.buyer_id, user.sub));
  if (!inv) throw new HttpError(403, 'You are not a party to this invoice.');
  if (eventType === 'INVOICE_ACCEPTED' && String(inv.status).toLowerCase() !== 'accepted') {
    throw new HttpError(409, 'This invoice has not been accepted by the buyer.');
  }
}

module.exports = { EVENT_TYPES, requireAnchorableInvoice, assertCanAttest };
