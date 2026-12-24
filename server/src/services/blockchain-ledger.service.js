'use strict';
const db = require('../config/db');
const env = require('../config/env');
const HttpError = require('../utils/http-error');
const blockchain = require('./blockchain.service');
const { hashWorkflowEvent } = require('./hash.service');

const HASH = /^0x[a-fA-F0-9]{64}$/;

async function logAuditEvent({
  actorUserId,
  entityType,
  entityId,
  eventType,
  txHash = null,
  networkName = blockchain.getNetworkLabel(),
  status = 'failed',
}) {
  try {
    const digits = String(entityId).replace(/\D/g, '');
    const numericEntityId = digits ? Number(digits.slice(-9)) || 0 : 0;
    await db.query(
      `INSERT INTO blockchain_events (initiated_by, entity_type, entity_id, event_type, transaction_hash, network_name, event_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [Number(actorUserId) || 0, String(entityType).slice(0, 50), numericEntityId, String(eventType).slice(0, 100), txHash, networkName, status]
    );
  } catch (err) {
    console.warn('[blockchain-ledger] Failed to write audit log:', err.message);
  }
}

async function anchorDocumentAndPersist({ entityType, entityId, documentHash, actorUserId }) {
  if (!entityType || !entityId || !HASH.test(documentHash || '')) {
    throw new HttpError(400, 'entityType, entityId and a 32-byte SHA-256 hash (0x + 64 hex chars) are required.');
  }

  const normalizedHash = documentHash.toLowerCase();
  const cleanType = String(entityType).trim().slice(0, 50);
  const cleanId = String(entityId).trim().slice(0, 100);

  const existing = await db.query(
    'SELECT id, entity_type, entity_id, document_hash, transaction_hash, block_number, contract_address, chain_id, status FROM blockchain_anchors WHERE document_hash = ? LIMIT 1',
    [normalizedHash]
  );

  if (existing.rows[0] && existing.rows[0].status === 'confirmed') {
    throw new HttpError(409, 'This document fingerprint is already anchored and confirmed in the registry.');
  }
  if (existing.rows[0] && existing.rows[0].status === 'pending') {
    throw new HttpError(409, 'An anchoring transaction for this document fingerprint is already pending confirmation.');
  }

  try {
    const chain = await blockchain.anchorDocument(normalizedHash, cleanType, cleanId);
    const [result] = await db.pool.execute(
      `INSERT INTO blockchain_anchors
        (entity_type, entity_id, document_hash, chain_id, contract_address, transaction_hash, block_number, anchored_by, status, confirmed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', NOW())
       ON DUPLICATE KEY UPDATE
        entity_type = VALUES(entity_type),
        entity_id = VALUES(entity_id),
        chain_id = VALUES(chain_id),
        contract_address = VALUES(contract_address),
        transaction_hash = VALUES(transaction_hash),
        block_number = VALUES(block_number),
        anchored_by = VALUES(anchored_by),
        status = 'confirmed',
        confirmed_at = NOW()`,
      [cleanType, cleanId, normalizedHash, chain.chainId, chain.contractAddress, chain.transactionHash, chain.blockNumber, actorUserId]
    );

    if (cleanType === 'invoice') {
      await db.query(
        `UPDATE invoices SET document_hash = ?, status = status WHERE invoice_number = ? OR invoice_id = ?`,
        [normalizedHash, cleanId, Number(cleanId) || -1]
      ).catch(() => {});
    }

    return {
      id: result.insertId || existing.rows[0]?.id || 1,
      entityType: cleanType,
      entityId: cleanId,
      documentHash: normalizedHash,
      status: 'confirmed',
      ...chain,
    };
  } catch (err) {
    if (err.status !== 409 && err.status !== 400) {
      if (err.status !== 503) {
        await db.pool
          .execute(
            `INSERT INTO blockchain_anchors
              (entity_type, entity_id, document_hash, chain_id, contract_address, transaction_hash, block_number, anchored_by, status, confirmed_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'failed', NULL)
             ON DUPLICATE KEY UPDATE
              chain_id = VALUES(chain_id),
              contract_address = VALUES(contract_address),
              transaction_hash = VALUES(transaction_hash),
              block_number = NULL,
              anchored_by = VALUES(anchored_by),
              status = 'failed',
              confirmed_at = NULL`,
            [
              cleanType,
              cleanId,
              normalizedHash,
              env.polygonChainId,
              env.contractAddress || null,
              err.transactionHash || null,
              actorUserId,
            ]
          )
          .catch(() => {});
      } else {
        await logAuditEvent({
          actorUserId,
          entityType: cleanType,
          entityId: cleanId,
          eventType: `ANCHOR_FAILED:${cleanType.toUpperCase()}`,
          txHash: err.transactionHash || null,
          status: 'failed',
        });
      }
    }
    throw err;
  }
}

async function recordWorkflowEventAndPersist({ entityType, entityId, eventType, actorUserId, details = {} }) {
  if (!entityType || !entityId || !eventType) {
    throw new HttpError(400, 'entityType, entityId and eventType are required.');
  }
  if (typeof details !== 'object' || details === null || Array.isArray(details)) {
    throw new HttpError(400, 'details must be an object.');
  }

  const cleanType = String(entityType).trim().slice(0, 50);
  const cleanId = String(entityId).trim().slice(0, 100);
  const cleanEvent = String(eventType).trim().slice(0, 100);

  const eventHash = hashWorkflowEvent({
    entityType: cleanType,
    entityId: cleanId,
    eventType: cleanEvent,
    actor: String(actorUserId),
    details,
  });

  const existing = await db.query(
    'SELECT id, event_hash, status FROM blockchain_workflow_events WHERE event_hash = ? LIMIT 1',
    [eventHash]
  );

  if (existing.rows[0] && existing.rows[0].status === 'confirmed') {
    throw new HttpError(409, 'This exact workflow event fingerprint is already recorded on-chain.');
  }

  try {
    const chain = await blockchain.recordWorkflowEvent(eventHash, cleanType, cleanId, cleanEvent);
    const [result] = await db.pool.execute(
      `INSERT INTO blockchain_workflow_events
        (event_type, entity_type, entity_id, event_hash, chain_id, transaction_hash, block_number, actor_user_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')
       ON DUPLICATE KEY UPDATE
        chain_id = VALUES(chain_id),
        transaction_hash = VALUES(transaction_hash),
        block_number = VALUES(block_number),
        status = 'confirmed'`,
      [cleanEvent, cleanType, cleanId, eventHash, chain.chainId, chain.transactionHash, chain.blockNumber, actorUserId]
    );

    return {
      id: result.insertId || existing.rows[0]?.id || 1,
      entityType: cleanType,
      entityId: cleanId,
      eventType: cleanEvent,
      eventHash,
      status: 'confirmed',
      ...chain,
    };
  } catch (err) {
    if (err.status !== 409 && err.status !== 400) {
      if (err.status !== 503) {
        await db.pool
          .execute(
            `INSERT INTO blockchain_workflow_events
              (event_type, entity_type, entity_id, event_hash, chain_id, transaction_hash, block_number, actor_user_id, status)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'failed')
             ON DUPLICATE KEY UPDATE
              chain_id = VALUES(chain_id),
              transaction_hash = VALUES(transaction_hash),
              block_number = NULL,
              status = 'failed'`,
            [cleanEvent, cleanType, cleanId, eventHash, env.polygonChainId, err.transactionHash || null, actorUserId]
          )
          .catch(() => {});
      } else {
        await logAuditEvent({
          actorUserId,
          entityType: cleanType,
          entityId: cleanId,
          eventType: `WORKFLOW_FAILED:${cleanEvent}`,
          txHash: err.transactionHash || null,
          status: 'failed',
        });
      }
    }
    throw err;
  }
}

async function getBlockchainSummaryMetrics(user) {
  const isAdmin = user.role === 'admin';
  const uid = user.sub;
  const [anchorsRes, workflowRes, eventsRes, unanchoredRes] = await Promise.all([
    db.query(
      `SELECT COUNT(*) total,
              SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) confirmed,
              SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) pending,
              SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) failed
       FROM blockchain_anchors WHERE anchored_by = ? OR ? = 1`,
      [uid, isAdmin ? 1 : 0]
    ),
    db.query(
      `SELECT COUNT(*) total,
              SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) confirmed,
              SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) pending,
              SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) failed
       FROM blockchain_workflow_events WHERE actor_user_id = ? OR ? = 1`,
      [uid, isAdmin ? 1 : 0]
    ),
    db.query(
      `SELECT COUNT(*) total,
              SUM(CASE WHEN event_status = 'pending' THEN 1 ELSE 0 END) pending,
              SUM(CASE WHEN event_status = 'failed' OR event_status = 'rejected' THEN 1 ELSE 0 END) failed
       FROM blockchain_events WHERE initiated_by = ? OR ? = 1`,
      [uid, isAdmin ? 1 : 0]
    ),
    db.query(
      `SELECT COUNT(*) total FROM invoices i
       LEFT JOIN blockchain_anchors ba ON ba.document_hash = i.document_hash AND ba.status = 'confirmed'
       WHERE ba.id IS NULL AND (i.issuer_id = ? OR ? = 1)`,
      [uid, isAdmin ? 1 : 0]
    ),
  ]);

  const a = anchorsRes.rows[0] || {};
  const w = workflowRes.rows[0] || {};
  const e = eventsRes.rows[0] || {};
  const u = unanchoredRes.rows[0] || {};

  return {
    totalAnchoredDocuments: Number(a.confirmed || 0),
    totalWorkflowEvents: Number(w.confirmed || 0),
    confirmedCount: Number(a.confirmed || 0) + Number(w.confirmed || 0),
    pendingCount: Number(a.pending || 0) + Number(w.pending || 0) + Number(e.pending || 0),
    failedCount: Number(a.failed || 0) + Number(w.failed || 0) + Number(e.failed || 0),
    unanchoredDocumentsCount: Number(u.total || 0),
  };
}

module.exports = {
  HASH,
  anchorDocumentAndPersist,
  recordWorkflowEventAndPersist,
  getBlockchainSummaryMetrics,
  logAuditEvent,
  contractAddress: () => env.contractAddress,
};
