'use strict';
const router = require('express').Router();
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const asyncHandler = require('../utils/async-handler');
const blockchain = require('../services/blockchain.service');
const ledger = require('../services/blockchain-ledger.service');
const HttpError = require('../utils/http-error');
const access = require('../services/entity-access');

router.use(authenticate);
const roles = ['farmer', 'buyer', 'transporter', 'warehouse', 'financier', 'insurer', 'admin'];

router.get(
  '/status',
  asyncHandler(async (req, res) => {
    const [status, metrics] = await Promise.all([
      blockchain.getBlockchainStatus(),
      ledger.getBlockchainSummaryMetrics(req.user),
    ]);
    res.json({
      ...status,
      metrics,
    });
  })
);

router.get(
  '/events',
  asyncHandler(async (req, res) => {
    const [rows] = await db.pool.execute(
      `SELECT * FROM (
         SELECT CONCAT('ANC-', a.id) AS record_key,
                'anchor' AS record_type,
                a.anchored_by AS actor_user_id,
                u1.name AS actor_name,
                a.entity_type,
                a.entity_id,
                CONCAT('DOCUMENT_ANCHORED:', UPPER(a.entity_type)) AS event_type,
                a.document_hash AS fingerprint,
                a.transaction_hash,
                a.block_number,
                a.contract_address,
                a.chain_id,
                CASE WHEN a.chain_id = 31337 THEN 'Hardhat Local EVM (31337)' ELSE 'Polygon Amoy' END AS network_name,
                a.status,
                a.created_at
           FROM blockchain_anchors a
           LEFT JOIN users u1 ON u1.user_id = a.anchored_by
          WHERE a.anchored_by = ? OR ? = 'admin'
         UNION ALL
         SELECT CONCAT('WFL-', w.id) AS record_key,
                'workflow_event' AS record_type,
                w.actor_user_id,
                u2.name AS actor_name,
                w.entity_type,
                w.entity_id,
                w.event_type,
                w.event_hash AS fingerprint,
                w.transaction_hash,
                w.block_number,
                NULL AS contract_address,
                w.chain_id,
                CASE WHEN w.chain_id = 31337 THEN 'Hardhat Local EVM (31337)' ELSE 'Polygon Amoy' END AS network_name,
                w.status,
                w.created_at
           FROM blockchain_workflow_events w
           LEFT JOIN users u2 ON u2.user_id = w.actor_user_id
          WHERE w.actor_user_id = ? OR ? = 'admin'
         UNION ALL
         SELECT CONCAT('AUD-', e.event_id) AS record_key,
                'audit' AS record_type,
                e.initiated_by AS actor_user_id,
                u3.name AS actor_name,
                e.entity_type,
                CAST(e.entity_id AS CHAR) AS entity_id,
                e.event_type,
                NULL AS fingerprint,
                e.transaction_hash,
                NULL AS block_number,
                NULL AS contract_address,
                NULL AS chain_id,
                e.network_name,
                e.event_status AS status,
                e.created_at
           FROM blockchain_events e
           LEFT JOIN users u3 ON u3.user_id = e.initiated_by
          WHERE e.initiated_by = ? OR ? = 'admin'
       ) AS ledger
       ORDER BY created_at DESC
       LIMIT 150`,
      [req.user.sub, req.user.role, req.user.sub, req.user.role, req.user.sub, req.user.role]
    );

    const items = rows.map((row) => ({
      ...row,
      explorer_url: blockchain.explorerTxUrl(row.transaction_hash, row.chain_id),
    }));
    res.json({ items });
  })
);

router.get(
  '/receipt/:txHash',
  asyncHandler(async (req, res) => {
    const receipt = await blockchain.getTransactionReceipt(req.params.txHash);
    res.json({ receipt });
  })
);

// Anchoring is limited to invoice documents the caller issued (or admin). The fingerprint always comes from
// the stored invoice, never from the request, so nobody can pre-register arbitrary or someone else's hashes.
router.post(
  '/anchor',
  authorize('farmer', 'admin'),
  asyncHandler(async (req, res) => {
    const { entityType, entityId, documentHash } = req.body || {};
    if (String(entityType || '').toLowerCase() !== 'invoice') {
      throw new HttpError(400, 'Only invoice documents can be anchored.');
    }
    const inv = await access.requireAnchorableInvoice(req.user, entityId);
    if (documentHash && String(documentHash).toLowerCase() !== String(inv.document_hash).toLowerCase()) {
      throw new HttpError(400, 'documentHash does not match the stored fingerprint of this invoice.');
    }
    const anchor = await ledger.anchorDocumentAndPersist({
      entityType: 'invoice',
      entityId: inv.invoice_number,
      documentHash: inv.document_hash,
      actorUserId: req.user.sub,
    });
    res.status(201).json({
      anchor,
      chain: blockchain.getNetworkLabel(),
      isLocalDemo: blockchain.isLocalDemo(),
    });
  })
);

// Manual workflow attestation: only parties to the record, only valid event types, and only a short note
// (arbitrary client-supplied JSON is not accepted).
router.post(
  '/events',
  authorize(...roles),
  asyncHandler(async (req, res) => {
    const { entityType, entityId, eventType, details } = req.body || {};
    const type = String(entityType || '').toLowerCase();
    const evt = String(eventType || '').toUpperCase();
    await access.assertCanAttest(req.user, type, entityId, evt);
    const note = details && typeof details.note === 'string' ? details.note.trim().slice(0, 500) : '';
    const event = await ledger.recordWorkflowEventAndPersist({
      entityType: type,
      entityId: String(entityId).trim(),
      eventType: evt,
      actorUserId: req.user.sub,
      details: { note },
    });
    res.status(201).json({
      event,
      chain: blockchain.getNetworkLabel(),
      isLocalDemo: blockchain.isLocalDemo(),
    });
  })
);

router.get(
  '/verify/:hash',
  asyncHandler(async (req, res) => {
    if (!ledger.HASH.test(req.params.hash)) {
      throw new HttpError(400, 'A valid SHA-256 hash (0x + 64 hex chars) is required.');
    }
    const hash = req.params.hash.toLowerCase();
    const [rows] = await db.pool.execute(
      'SELECT * FROM blockchain_anchors WHERE document_hash = ? ORDER BY created_at DESC LIMIT 1',
      [hash]
    );
    const verifiedOnChain = await blockchain.verifyDocument(hash);
    const anchor = rows[0] || null;
    const historicalReceiptAvailable = anchor?.transaction_hash
      ? await blockchain.hasTransactionReceipt(anchor.transaction_hash)
      : false;
    res.json({
      hash,
      recordedInDatabase: Boolean(anchor),
      verifiedOnChain,
      historicalReceiptAvailable,
      currentContractAddress: ledger.contractAddress() || null,
      isLocalDemo: blockchain.isLocalDemo(),
      network: blockchain.getNetworkLabel(),
      status: verifiedOnChain ? 'verified' : 'not_found',
      anchor,
      explorerUrl: anchor?.transaction_hash ? blockchain.explorerTxUrl(anchor.transaction_hash, anchor.chain_id) : null,
    });
  })
);

router.get(
  '/verify-event/:hash',
  asyncHandler(async (req, res) => {
    if (!ledger.HASH.test(req.params.hash)) {
      throw new HttpError(400, 'A valid event hash (0x + 64 hex chars) is required.');
    }
    const hash = req.params.hash.toLowerCase();
    const [rows] = await db.pool.execute(
      'SELECT * FROM blockchain_workflow_events WHERE event_hash = ? LIMIT 1',
      [hash]
    );
    const verifiedOnChain = await blockchain.verifyWorkflowEvent(hash);
    const event = rows[0] || null;
    const historicalReceiptAvailable = event?.transaction_hash
      ? await blockchain.hasTransactionReceipt(event.transaction_hash)
      : false;
    res.json({
      hash,
      recordedInDatabase: Boolean(event),
      verifiedOnChain,
      historicalReceiptAvailable,
      currentContractAddress: ledger.contractAddress() || null,
      isLocalDemo: blockchain.isLocalDemo(),
      network: blockchain.getNetworkLabel(),
      status: verifiedOnChain ? 'verified' : 'not_found',
      event,
      explorerUrl: event?.transaction_hash ? blockchain.explorerTxUrl(event.transaction_hash, event.chain_id) : null,
    });
  })
);

module.exports = router;
