'use strict';
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const multer = require('multer');
const rateLimit = require('express-rate-limit');

const env = require('./config/env');
const db = require('./config/db');
const { notFound, errorHandler } = require('./middleware/error-handler');
const { authenticate, authorize } = require('./middleware/auth');
const asyncHandler = require('./utils/async-handler');
const HttpError = require('./utils/http-error');
const { sha256Buffer } = require('./services/hash.service');
const ledger = require('./services/blockchain-ledger.service');
const {
  calculateNetting,
  parseAmountToPaise,
  ALLOWED_CURRENCIES,
  ALLOWED_OBLIGATION_TYPES,
} = require('./services/settlement.service');

fs.mkdirSync(env.uploadDir, { recursive: true });
const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
    cb(null, crypto.randomUUID() + (ext || '.bin'));
  },
});

const invoiceUpload = multer({
  storage: uploadStorage,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'text/plain', 'text/csv', 'application/json'];
    const ok = allowed.includes(file.mimetype);
    cb(ok ? null : new HttpError(400, 'Accepted invoice file types: PDF, JPG, PNG, TXT, CSV, JSON.'), ok);
  },
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, frameguard: false, crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: false }));
// CORS allowlist: configured frontend origins, APP_URL, and same-origin requests (Origin host === Host header).
// Requests with no Origin header (curl, server-to-server, same-origin GETs) are not browser cross-origin calls and pass through.
const allowedOrigins = new Set(env.frontendOrigins.filter(Boolean));
if (process.env.APP_URL && !/MY_APP_URL/.test(process.env.APP_URL)) {
  try { allowedOrigins.add(new URL(process.env.APP_URL).origin); } catch { /* ignore malformed APP_URL */ }
}
app.use(
  cors((req, cb) => {
    const origin = req.header('Origin');
    let allow = !origin || allowedOrigins.has(origin);
    if (!allow) {
      try { allow = new URL(origin).host === req.header('Host'); } catch { allow = false; }
    }
    cb(null, { origin: allow, credentials: true });
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const prefix = env.apiPrefix;
app.use(prefix, rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));
// Stricter limit on auth endpoints to slow down password guessing. Only failed attempts (status >= 400) count.
app.use(
  ['login', 'register', 'firebase'].map((p) => `${prefix}/auth/${p}`),
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.AUTH_RATE_LIMIT || 10),
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many failed attempts. Please wait 15 minutes and try again.' },
  })
);
app.use(require('./middleware/audit-trail'));

app.get('/health', async (_req, res) => {
  try {
    const isLocal = env.blockchainMode === 'local' || Number(env.polygonChainId) === 31337;
    res.json({
      status: 'ok',
      service: 'AgriSettleX API',
      database: await db.health(),
      blockchain: {
        mode: isLocal ? 'local' : 'amoy',
        isLocalDemo: isLocal,
        network: isLocal ? 'Hardhat Local EVM' : 'Polygon Amoy',
        chainId: env.polygonChainId,
      },
      environment: env.nodeEnv,
    });
  } catch (e) {
    res.status(503).json({ status: 'degraded', database: { connected: false }, message: e.message || 'Check database configuration.' });
  }
});

app.use(`${prefix}/auth`, require('./routes/auth.routes'));
app.use(`${prefix}/listings`, require('./routes/listings.routes'));
app.use(`${prefix}/blockchain`, require('./routes/blockchain.routes'));

app.get(
  `${prefix}/dashboard/overview`,
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.user.sub;
    const role = req.user.role;
    const { rows: crops } = await db.query(`SELECT COUNT(*) total,COALESCE(SUM(quantity),0) quantity FROM crop_listings WHERE farmer_id=?`, [id]);
    const { rows: invoices } = await db.query(`SELECT COUNT(*) total,COALESCE(SUM(amount),0) amount FROM invoices WHERE issuer_id=?`, [id]);
    const { rows: obligations } = await db.query(`SELECT COALESCE(SUM(amount),0) amount,COUNT(*) total FROM financial_obligations WHERE debtor_id=? AND status IN ('pending','proposed')`, [id]);
    const { rows: agreements } = await db.query(`SELECT COUNT(*) total FROM agreements WHERE farmer_id=? OR buyer_id=?`, [id, id]);
    res.json({
      role,
      metrics: {
        cropListings: crops[0]?.total || 0,
        listedQuantity: crops[0]?.quantity || 0,
        invoices: invoices[0]?.total || 0,
        invoicedAmount: invoices[0]?.amount || 0,
        pendingPayables: obligations[0]?.amount || 0,
        pendingObligations: obligations[0]?.total || 0,
        agreements: agreements[0]?.total || 0,
      },
    });
  })
);

// Agreements
app.get(
  `${prefix}/agreements`,
  authenticate,
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT a.*,f.name farmer_name,b.name buyer_name,l.crop_name,
              COALESCE((SELECT sh.status FROM shipments sh WHERE sh.agreement_id=a.agreement_id ORDER BY sh.shipment_id DESC LIMIT 1),'pending') AS delivery_status,
              (SELECT dc.received_quantity FROM delivery_confirmations dc JOIN shipments sh2 ON sh2.shipment_id=dc.shipment_id WHERE sh2.agreement_id=a.agreement_id ORDER BY dc.confirmation_id DESC LIMIT 1) AS received_quantity
       FROM agreements a
       JOIN users f ON f.user_id=a.farmer_id
       JOIN users b ON b.user_id=a.buyer_id
       JOIN crop_listings l ON l.listing_id=a.listing_id
       WHERE a.farmer_id=? OR a.buyer_id=? OR ?='admin'
       ORDER BY a.created_at DESC`,
      [req.user.sub, req.user.sub, req.user.role]
    );
    res.json({ items: rows });
  })
);

app.post(
  `${prefix}/agreements`,
  authenticate,
  authorize('buyer', 'admin'),
  asyncHandler(async (req, res) => {
    const listingId = Number(String(req.body?.listingId || '').replace(/^CRP-/i, ''));
    const quantity = Number(req.body?.quantity);
    const deliveryDate = req.body?.deliveryDate ? String(req.body.deliveryDate).trim() : null;
    if (!Number.isInteger(listingId) || listingId <= 0 || !Number.isFinite(quantity) || quantity <= 0) {
      throw new HttpError(400, 'A valid listingId and positive quantity are required.');
    }
    const { rows: listingRows } = await db.query('SELECT * FROM crop_listings WHERE listing_id = ?', [listingId]);
    const listing = listingRows[0];
    if (!listing) throw new HttpError(404, 'Crop listing not found.');
    if (String(listing.status || '').toLowerCase() !== 'available') {
      throw new HttpError(409, 'This crop listing is no longer available.');
    }
    if (quantity > Number(listing.quantity)) {
      throw new HttpError(400, `Requested quantity (${quantity}) exceeds available lot quantity (${listing.quantity}).`);
    }
    const buyerId = req.user.role === 'admin' && req.body?.buyerId ? Number(req.body.buyerId) : Number(req.user.sub);
    if (buyerId === Number(listing.farmer_id)) {
      throw new HttpError(400, 'Farmer and buyer must be distinct participants.');
    }

    const ins = await db.query(
      `INSERT INTO agreements(listing_id, farmer_id, buyer_id, agreed_quantity, agreed_price, delivery_date, status)
       VALUES(?,?,?,?,?,?,?)`,
      [listing.listing_id, listing.farmer_id, buyerId, quantity, listing.expected_price, deliveryDate, 'pending']
    );
    const agreementId = ins.insertId;
    const trackingRef = `AGX-SHP-${agreementId}`;
    // Transporter is assigned later (transporter_id is nullable); never hardcode a user id here.
    await db.query(
      `INSERT INTO shipments(agreement_id, transporter_id, tracking_reference, status) VALUES(?,?,?,?)`,
      [agreementId, null, trackingRef, 'pending']
    );

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'agreement',
        entityId: `AGR-${agreementId}`,
        eventType: 'AGREEMENT_CREATED',
        actorUserId: req.user.sub,
        details: { agreementId, listingId: listing.listing_id, quantity, unitPrice: listing.expected_price },
      });
    } catch (err) {
      blockchainError = err.message;
    }

    res.status(201).json({
      item: {
        agreement_id: agreementId,
        listing_id: listing.listing_id,
        farmer_id: listing.farmer_id,
        buyer_id: buyerId,
        agreed_quantity: quantity,
        agreed_price: Number(listing.expected_price),
        delivery_date: deliveryDate,
        status: 'pending',
        delivery_status: 'pending',
        crop_name: listing.crop_name,
      },
      blockchainEvent,
      blockchainError,
    });
  })
);

app.post(
  `${prefix}/agreements/:id/accept`,
  authenticate,
  authorize('farmer', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(String(req.params.id).replace(/^AGR-/i, ''));
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'A valid agreement id is required.');
    const { rows } = await db.query('SELECT * FROM agreements WHERE agreement_id = ?', [id]);
    const agr = rows[0];
    if (!agr) throw new HttpError(404, 'Agreement not found.');
    // Buyers propose agreements, so only the farmer who owns the lot (or an admin) may accept one.
    if (req.user.role !== 'admin' && Number(agr.farmer_id) !== Number(req.user.sub)) {
      throw new HttpError(403, 'Only the farmer on this agreement can accept it.');
    }
    if (String(agr.status || '').toLowerCase() !== 'pending') {
      throw new HttpError(409, `Only pending agreements can be accepted (current status: ${agr.status}).`);
    }

    // Step 1: atomically claim the agreement so a double-click / retry cannot accept it twice.
    const claim = await db.query(
      'UPDATE agreements SET status = ? WHERE agreement_id = ? AND status = ?',
      ['approved', agr.agreement_id, 'pending']
    );
    if (!claim.affectedRows) throw new HttpError(409, 'This agreement was already processed.');

    // Step 2: take the quantity from the lot in one conditional statement (no overselling under concurrency).
    const agreedQty = Number(agr.agreed_quantity);
    let stock;
    try {
      stock = await db.query(
        'UPDATE crop_listings SET quantity = quantity - ? WHERE listing_id = ? AND quantity >= ?',
        [agreedQty, agr.listing_id, agreedQty]
      );
    } catch (err) {
      await db.query('UPDATE agreements SET status = ? WHERE agreement_id = ?', ['pending', agr.agreement_id]).catch(() => {});
      throw err;
    }
    if (!stock.affectedRows) {
      await db.query('UPDATE agreements SET status = ? WHERE agreement_id = ?', ['pending', agr.agreement_id]);
      throw new HttpError(409, 'Not enough quantity left in the listing to accept this agreement.');
    }
    const { rows: lotRows } = await db.query('SELECT * FROM crop_listings WHERE listing_id = ?', [agr.listing_id]);
    if (lotRows[0] && Number(lotRows[0].quantity) <= 0) {
      await db.query('UPDATE crop_listings SET status = ? WHERE listing_id = ?', ['sold', agr.listing_id]);
    }

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'agreement',
        entityId: `AGR-${agr.agreement_id}`,
        eventType: 'AGREEMENT_ACCEPTED',
        actorUserId: req.user.sub,
        details: { agreementId: agr.agreement_id, quantity: agr.agreed_quantity, price: agr.agreed_price },
      });
    } catch (err) {
      blockchainError = err.message;
    }
    res.json({ item: { ...agr, status: 'approved' }, blockchainEvent, blockchainError });
  })
);

app.post(
  `${prefix}/agreements/:id/confirm-delivery`,
  authenticate,
  authorize('buyer', 'warehouse', 'admin'),
  asyncHandler(async (req, res) => {
    const id = Number(String(req.params.id).replace(/^AGR-/i, ''));
    const { rows } = await db.query('SELECT * FROM agreements WHERE agreement_id = ?', [id]);
    const agr = rows[0];
    if (!agr) throw new HttpError(404, 'Agreement not found.');
    if (req.user.role === 'buyer' && Number(agr.buyer_id) !== Number(req.user.sub)) {
      throw new HttpError(403, 'Only the assigned buyer can confirm delivery for this agreement.');
    }
    if (!['approved', 'active'].includes(String(agr.status || '').toLowerCase())) {
      throw new HttpError(409, 'Delivery can only be confirmed for an accepted agreement.');
    }
    const upd = await db.query('UPDATE shipments SET status = ? WHERE agreement_id = ?', ['delivered', agr.agreement_id]);
    if (!upd.affectedRows) {
      await db.query(
        'INSERT INTO shipments(agreement_id, transporter_id, tracking_reference, status) VALUES(?,?,?,?)',
        [agr.agreement_id, null, `AGX-SHP-${agr.agreement_id}`, 'delivered']
      );
    }
    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'agreement',
        entityId: `AGR-${agr.agreement_id}`,
        eventType: 'DELIVERY_CONFIRMED',
        actorUserId: req.user.sub,
        details: { agreementId: agr.agreement_id, confirmedQuantity: agr.agreed_quantity },
      });
    } catch (err) {
      blockchainError = err.message;
    }
    res.json({ item: { ...agr, deliveryConfirmed: true, delivery_status: 'delivered' }, blockchainEvent, blockchainError });
  })
);

// Invoices: list, duplicate screen, private upload + SHA-256 + anchor, authorized download, buyer review
app.get(
  `${prefix}/invoices`,
  authenticate,
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT i.*,a.farmer_id,a.buyer_id,u.name issuer_name,b.name buyer_name,
              ba.transaction_hash,ba.block_number,ba.contract_address,ba.chain_id,
              COALESCE(ba.status,'not_anchored') AS blockchain_status
       FROM invoices i
       JOIN agreements a ON a.agreement_id=i.agreement_id
       JOIN users u ON u.user_id=i.issuer_id
       LEFT JOIN users b ON b.user_id=a.buyer_id
       LEFT JOIN blockchain_anchors ba ON ba.document_hash=i.document_hash
       WHERE i.issuer_id=? OR a.buyer_id=? OR ?='admin' OR ?='financier'
       ORDER BY i.created_at DESC`,
      [req.user.sub, req.user.sub, req.user.role, req.user.role]
    );
    res.json({ items: rows });
  })
);

app.get(
  `${prefix}/invoices/check-duplicate`,
  authenticate,
  authorize('financier', 'farmer', 'buyer', 'admin'),
  asyncHandler(async (req, res) => {
    const query = String(req.query?.query || '').trim();
    if (!query) throw new HttpError(400, 'query parameter (invoice number or SHA-256 hash) is required.');
    const isHash = ledger.HASH.test(query);
    const normalized = isHash ? query.toLowerCase() : query;
    const { rows: matches } = await db.query(
      `SELECT i.invoice_id,i.invoice_number,i.amount,i.status,i.document_hash,u.name AS issuer_name,
              ba.status AS blockchain_status,ba.transaction_hash
       FROM invoices i
       LEFT JOIN users u ON u.user_id=i.issuer_id
       LEFT JOIN blockchain_anchors ba ON ba.document_hash=i.document_hash
       WHERE LOWER(i.invoice_number)=LOWER(?) OR LOWER(COALESCE(i.document_hash,''))=LOWER(?)`,
      [normalized, normalized]
    );
    let verifiedOnChain = false;
    let blockchainError = null;
    const hashToCheck = isHash ? normalized : matches[0]?.document_hash || null;
    if (hashToCheck && ledger.HASH.test(hashToCheck)) {
      try {
        const blockchainSvc = require('./services/blockchain.service');
        verifiedOnChain = await blockchainSvc.verifyDocument(hashToCheck);
      } catch (err) {
        blockchainError = err.message;
      }
    }
    const duplicateDetected = matches.length > 0 || verifiedOnChain;
    const netLabel =
      env.blockchainMode === 'local' || Number(env.polygonChainId) === 31337
        ? 'local Hardhat EVM (LOCAL BLOCKCHAIN DEMO)'
        : 'Polygon Amoy';
    res.json({
      query,
      isHashQuery: isHash,
      duplicateDetected,
      matches,
      verifiedOnChain,
      blockchainError,
      summary: duplicateDetected
        ? `Matched ${matches.length} registry record(s)${verifiedOnChain ? ` and confirmed existing SHA-256 fingerprint on ${netLabel}` : ''}.`
        : 'No matching invoice number or document fingerprint found in database or smart contract.',
    });
  })
);

app.post(
  `${prefix}/invoices`,
  authenticate,
  authorize('farmer', 'admin'),
  invoiceUpload.single('document'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Invoice document file is required.');
    const safeCleanup = () => {
      try {
        if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      } catch {}
    };

    // agreementId is mandatory: never fall back to a default agreement.
    const rawAgreementId = String(req.body.agreementId ?? '').trim();
    const agreementId = rawAgreementId ? Number(rawAgreementId.replace(/^AGR-/i, '')) : NaN;
    const invoiceNumber = String(req.body.invoiceNumber || '').trim();
    const amount = Number(req.body.amount);
    const dueDate = req.body.dueDate ? String(req.body.dueDate).trim() : null;
    const autoAnchor = req.body.autoAnchor !== 'false';

    if (!invoiceNumber || !Number.isFinite(amount) || amount <= 0 || !Number.isInteger(agreementId) || agreementId <= 0) {
      safeCleanup();
      throw new HttpError(400, 'agreementId, invoiceNumber, and a positive amount are required.');
    }
    if (invoiceNumber.length > 100) {
      safeCleanup();
      throw new HttpError(400, 'invoiceNumber must be 100 characters or fewer.');
    }

    const { rows: agRows } = await db.query('SELECT * FROM agreements WHERE agreement_id = ?', [agreementId]);
    if (!agRows[0]) {
      safeCleanup();
      throw new HttpError(400, 'Referenced purchase agreement does not exist.');
    }
    if (req.user.role !== 'admin' && Number(agRows[0].farmer_id) !== Number(req.user.sub)) {
      safeCleanup();
      throw new HttpError(403, 'You can only upload invoices for your own purchase agreements.');
    }
    if (!['approved', 'active'].includes(String(agRows[0].status || '').toLowerCase())) {
      safeCleanup();
      throw new HttpError(409, 'Invoices can only be uploaded for an accepted purchase agreement.');
    }

    const documentHash = sha256Buffer(fs.readFileSync(req.file.path));
    const duplicateResponse = (existing) =>
      res.status(409).json({
        error: 'Duplicate invoice fingerprint or invoice number detected. Upload blocked to prevent double financing.',
        // Only reveal details of the caller's own invoice; never another issuer's record.
        ...(existing && Number(existing.issuer_id) === Number(req.user.sub)
          ? { duplicateOf: { invoice_id: existing.invoice_id, invoice_number: existing.invoice_number, status: existing.status } }
          : {}),
        documentHash,
      });

    const { rows: dup } = await db.query(
      'SELECT invoice_id, issuer_id, invoice_number, status FROM invoices WHERE document_hash = ? OR (issuer_id = ? AND invoice_number = ?)',
      [documentHash, req.user.sub, invoiceNumber]
    );
    if (dup.length) {
      safeCleanup();
      return duplicateResponse(dup[0]);
    }

    const storageKey = path.basename(req.file.path);
    const originalFileName = path.basename(req.file.originalname || 'invoice');

    let insertRes;
    try {
      insertRes = await db.query(
        `INSERT INTO invoices(agreement_id, issuer_id, invoice_number, amount, due_date, document_hash, storage_key, original_file_name, status)
         VALUES(?,?,?,?,?,?,?,?,?)`,
        [agreementId, req.user.sub, invoiceNumber, amount, dueDate, documentHash, storageKey, originalFileName, 'pending']
      );
    } catch (err) {
      // Two concurrent uploads can both pass the SELECT above; the unique indexes are the real guard.
      safeCleanup();
      if (err.code === 'ER_DUP_ENTRY' || err.code === '23505') return duplicateResponse(null);
      throw err;
    }

    let anchor = null;
    let blockchainError = null;
    let blockchainStatus = 'not_anchored';

    if (autoAnchor) {
      try {
        anchor = await ledger.anchorDocumentAndPersist({
          entityType: 'invoice',
          entityId: invoiceNumber,
          documentHash,
          actorUserId: req.user.sub,
        });
        blockchainStatus = 'confirmed';
      } catch (err) {
        blockchainError = err.message;
        blockchainStatus = err.status === 503 ? 'not_anchored' : 'failed';
      }
    }

    res.status(201).json({
      item: {
        invoice_id: insertRes.insertId,
        agreement_id: agreementId,
        issuer_id: req.user.sub,
        invoice_number: invoiceNumber,
        amount,
        due_date: dueDate,
        document_hash: documentHash,
        original_file_name: originalFileName,
        status: 'pending',
        blockchain_status: blockchainStatus,
        transaction_hash: anchor?.transactionHash || null,
        block_number: anchor?.blockNumber || null,
        contract_address: anchor?.contractAddress || null,
      },
      documentHash,
      storedPrivately: true,
      anchored: Boolean(anchor),
      blockchainStatus,
      anchor,
      blockchainError,
    });
  })
);

app.get(
  `${prefix}/invoices/:id/document`,
  authenticate,
  asyncHandler(async (req, res) => {
    const rawId = String(req.params.id);
    const numId = Number(rawId);
    const { rows } = await db.query(
      'SELECT i.*, a.buyer_id FROM invoices i JOIN agreements a ON a.agreement_id=i.agreement_id WHERE i.invoice_id = ? OR i.invoice_number = ?',
      [Number.isFinite(numId) ? numId : -1, rawId]
    );
    const inv = rows[0];
    if (!inv || !inv.storage_key) throw new HttpError(404, 'Invoice document not found.');
    const allowed =
      req.user.role === 'admin' ||
      Number(inv.issuer_id) === Number(req.user.sub) ||
      Number(inv.buyer_id) === Number(req.user.sub);
    if (!allowed) throw new HttpError(403, 'You do not have permission to access this private invoice file.');

    const baseDir = path.resolve(env.uploadDir);
    const filePath = path.resolve(baseDir, path.basename(inv.storage_key));
    if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
      throw new HttpError(404, 'Stored private invoice file is unavailable.');
    }
    res.download(filePath, inv.original_file_name || 'invoice-document');
  })
);

app.post(
  `${prefix}/invoices/:id/review`,
  authenticate,
  authorize('buyer', 'admin'),
  asyncHandler(async (req, res) => {
    const decision = String(req.body?.decision || '').toLowerCase();
    if (!['accepted', 'disputed', 'rejected'].includes(decision)) {
      throw new HttpError(400, 'decision must be accepted, disputed, or rejected.');
    }
    const rawId = String(req.params.id);
    const numId = Number(rawId);
    const { rows } = await db.query(
      'SELECT i.*, a.buyer_id FROM invoices i JOIN agreements a ON a.agreement_id=i.agreement_id WHERE i.invoice_id = ? OR i.invoice_number = ?',
      [Number.isFinite(numId) ? numId : -1, rawId]
    );
    const inv = rows[0];
    if (!inv) throw new HttpError(404, 'Invoice not found.');
    if (req.user.role !== 'admin' && Number(inv.buyer_id) !== Number(req.user.sub)) {
      throw new HttpError(403, 'Only the buyer on this agreement can review the invoice.');
    }
    await db.query('UPDATE invoices SET status = ? WHERE invoice_id = ?', [decision, inv.invoice_id]);
    const eventType = decision === 'accepted' ? 'INVOICE_ACCEPTED' : decision === 'disputed' ? 'INVOICE_DISPUTED' : 'INVOICE_REJECTED';

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'invoice',
        entityId: inv.invoice_number,
        eventType,
        actorUserId: req.user.sub,
        details: { invoiceId: inv.invoice_id, decision, note: req.body?.note || '' },
      });
    } catch (err) {
      blockchainError = err.message;
    }
    res.json({ item: { ...inv, status: decision }, blockchainEvent, blockchainError });
  })
);

// Shipments
app.get(
  `${prefix}/shipments`,
  authenticate,
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT s.*,a.farmer_id,a.buyer_id,a.agreed_quantity,a.delivery_date,
              l.crop_name,l.location AS pickup_location,b.address AS destination_location
       FROM shipments s
       JOIN agreements a ON a.agreement_id=s.agreement_id
       LEFT JOIN crop_listings l ON l.listing_id=a.listing_id
       LEFT JOIN users b ON b.user_id=a.buyer_id
       WHERE a.farmer_id=? OR a.buyer_id=? OR s.transporter_id=? OR ?='admin' OR ?='warehouse'
          OR (?='transporter' AND s.transporter_id IS NULL)
       ORDER BY s.created_at DESC`,
      [req.user.sub, req.user.sub, req.user.sub, req.user.role, req.user.role, req.user.role]
    );
    res.json({ items: rows });
  })
);

app.post(
  `${prefix}/shipments/:id/status`,
  authenticate,
  authorize('transporter', 'warehouse', 'buyer', 'admin'),
  asyncHandler(async (req, res) => {
    const status = String(req.body?.status || '').toLowerCase().replace(/\s+/g, '_');
    const map = { dispatched: 'dispatched', in_transit: 'in_transit', delivered: 'delivered', pending: 'pending' };
    if (!map[status]) throw new HttpError(400, 'Valid shipment status required (dispatched, in_transit, delivered).');
    const rawId = String(req.params.id);
    const numId = Number(rawId.replace(/^SHP-/i, ''));
    const { rows } = await db.query(
      `SELECT s.*, a.buyer_id, a.farmer_id
       FROM shipments s
       JOIN agreements a ON a.agreement_id=s.agreement_id
       WHERE s.shipment_id = ? OR s.tracking_reference = ?`,
      [Number.isFinite(numId) ? numId : -1, rawId]
    );
    const shp = rows[0];
    if (!shp) throw new HttpError(404, 'Shipment not found.');
    const allowed =
      req.user.role === 'admin' ||
      req.user.role === 'warehouse' ||
      (req.user.role === 'transporter' && (!shp.transporter_id || Number(shp.transporter_id) === Number(req.user.sub))) ||
      (req.user.role === 'buyer' && Number(shp.buyer_id) === Number(req.user.sub));
    if (!allowed) throw new HttpError(403, 'You are not assigned to update this shipment.');
    // Shipments start unassigned: the first transporter to update one claims it (atomic, so two cannot both claim).
    if (req.user.role === 'transporter' && !shp.transporter_id) {
      const claim = await db.query(
        'UPDATE shipments SET transporter_id = ? WHERE shipment_id = ? AND transporter_id IS NULL',
        [req.user.sub, shp.shipment_id]
      );
      if (!claim.affectedRows) throw new HttpError(409, 'This shipment was just assigned to another transporter.');
      shp.transporter_id = req.user.sub;
    }
    await db.query('UPDATE shipments SET status = ? WHERE shipment_id = ?', [map[status], shp.shipment_id]);
    const eventMap = {
      dispatched: 'SHIPMENT_DISPATCHED',
      in_transit: 'SHIPMENT_IN_TRANSIT',
      delivered: 'SHIPMENT_DELIVERED',
      pending: 'SHIPMENT_UPDATED',
    };

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'shipment',
        entityId: shp.tracking_reference || `SHP-${shp.shipment_id}`,
        eventType: eventMap[map[status]],
        actorUserId: req.user.sub,
        details: { shipmentId: shp.shipment_id, status: map[status] },
      });
    } catch (err) {
      blockchainError = err.message;
    }
    res.json({ item: { ...shp, status: map[status] }, blockchainEvent, blockchainError });
  })
);

// Settlements (prototype record & approval attestations only; no funds transferred)
// Note: server/src/routes/settlements.routes.js targets an unmounted PostgreSQL UUID schema and is intentionally NOT mounted here.
const MAX_OBLIGATION_AMOUNT = 1_000_000_000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value) {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function normalizeObligationRow(row) {
  const status = String(row.status || 'pending').toLowerCase();
  const isSettled = row.is_settled === true || row.is_settled === 1 || ['settled', 'completed', 'paid'].includes(status);
  const isReserved =
    (row.reserved_batch_id !== null && row.reserved_batch_id !== undefined && row.reserved_batch_id !== '') ||
    status === 'reserved';
  const verified =
    typeof row.verified === 'boolean'
      ? row.verified
      : row.verified === 1 || row.verified === '1'
        ? true
        : ['verified', 'approved', 'confirmed', 'accepted', 'reserved', 'settled', 'completed'].includes(status);
  return {
    ...row,
    amount: Number(row.amount || 0),
    currency: String(row.currency || 'INR').toUpperCase(),
    obligation_type: row.obligation_type || 'invoice_payable',
    verified,
    is_settled: isSettled,
    reserved_batch_id: row.reserved_batch_id != null ? Number(row.reserved_batch_id) : null,
    is_reserved: isReserved,
  };
}

function decorateCalculation(calc, usersById) {
  return {
    ...calc,
    netTotal: calc.netAmount,
    transfers: calc.transfers.map((t) => {
      const fromUser = usersById.get(Number(t.from));
      const toUser = usersById.get(Number(t.to));
      return {
        ...t,
        fromName: fromUser?.name || `User #${t.from}`,
        fromRole: fromUser?.role || '',
        toName: toUser?.name || `User #${t.to}`,
        toRole: toUser?.role || '',
      };
    }),
    participantNetPositions: calc.participantNetPositions.map((p) => {
      const user = usersById.get(Number(p.participantId));
      return {
        ...p,
        participantName: user?.name || `User #${p.participantId}`,
        participantRole: user?.role || '',
      };
    }),
    cycleReductions: (calc.cycleReductions || []).map((c) => ({
      ...c,
      participantNames: c.participants.map((pid) => usersById.get(Number(pid))?.name || `User #${pid}`),
    })),
  };
}

async function fetchParticipantDirectoryMap() {
  const { rows } = await db.query('SELECT user_id,name,role,address FROM users ORDER BY user_id ASC');
  const map = new Map();
  rows.forEach((u) => map.set(Number(u.user_id), u));
  return { rows, map };
}

app.get(
  `${prefix}/settlements/participants`,
  authenticate,
  asyncHandler(async (_req, res) => {
    const { rows } = await fetchParticipantDirectoryMap();
    res.json({ items: rows });
  })
);

app.get(
  `${prefix}/settlements/obligations`,
  authenticate,
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT o.*,d.name debtor_name,d.role debtor_role,c.name creditor_name,c.role creditor_role,i.invoice_number
       FROM financial_obligations o
       JOIN users d ON d.user_id=o.debtor_id
       JOIN users c ON c.user_id=o.creditor_id
       LEFT JOIN invoices i ON i.invoice_id=o.invoice_id
       WHERE o.debtor_id=? OR o.creditor_id=? OR ? IN ('admin','financier')
       ORDER BY o.created_at DESC`,
      [req.user.sub, req.user.sub, req.user.role]
    );
    const statusFilter = req.query.status ? String(req.query.status).trim().toLowerCase() : '';
    const currencyFilter = req.query.currency ? String(req.query.currency).trim().toUpperCase() : '';
    const items = rows
      .map(normalizeObligationRow)
      .filter((o) => (!statusFilter || String(o.status || '').toLowerCase() === statusFilter))
      .filter((o) => (!currencyFilter || o.currency === currencyFilter));
    res.json({ items });
  })
);

app.post(
  `${prefix}/settlements/obligations`,
  authenticate,
  authorize('farmer', 'buyer', 'transporter', 'warehouse', 'financier', 'admin'),
  asyncHandler(async (req, res) => {
    const debtorId = Number(req.body?.debtorId);
    const creditorId = Number(req.body?.creditorId);
    const rawAmount = req.body?.amount;
    const currency = String(req.body?.currency || 'INR').trim().toUpperCase();
    const obligationType = String(req.body?.obligationType || 'invoice_payable').trim().toLowerCase();
    const referenceCode = req.body?.referenceCode ? String(req.body.referenceCode).trim() : '';
    const notes = req.body?.notes ? String(req.body.notes).trim() : '';
    const dueDate = req.body?.dueDate ? String(req.body.dueDate).trim() : '';
    const rawInvoiceId = req.body?.invoiceId;
    const requestedVerify = req.body?.autoVerify === true || req.body?.verified === true;

    if (!Number.isInteger(debtorId) || debtorId <= 0 || !Number.isInteger(creditorId) || creditorId <= 0) {
      throw new HttpError(400, 'Please select valid debtor and creditor participants.');
    }
    if (debtorId === creditorId) {
      throw new HttpError(400, 'Debtor and creditor must be two different participants.');
    }
    if (!ALLOWED_CURRENCIES.includes(currency)) {
      throw new HttpError(400, `Unsupported currency. Allowed currencies: ${ALLOWED_CURRENCIES.join(', ')}.`);
    }
    if (!ALLOWED_OBLIGATION_TYPES.includes(obligationType)) {
      throw new HttpError(400, `Invalid obligation type. Allowed types: ${ALLOWED_OBLIGATION_TYPES.join(', ')}.`);
    }

    const amountPaise = parseAmountToPaise(rawAmount);
    if (amountPaise === null || amountPaise <= 0n) {
      throw new HttpError(400, 'Amount must be a positive number with up to 2 decimal places.');
    }
    const numericAmount = Number(amountPaise) / 100;
    if (numericAmount > MAX_OBLIGATION_AMOUNT) {
      throw new HttpError(400, `Amount cannot exceed ${currency} ${MAX_OBLIGATION_AMOUNT.toLocaleString('en-IN')}.`);
    }
    if (dueDate && !isValidIsoDate(dueDate)) {
      throw new HttpError(400, 'Due date must be a valid date in YYYY-MM-DD format.');
    }
    if (referenceCode.length > 80) {
      throw new HttpError(400, 'Reference code must be 80 characters or fewer.');
    }
    if (notes.length > 300) {
      throw new HttpError(400, 'Notes must be 300 characters or fewer.');
    }

    let invoiceId = null;
    if (rawInvoiceId !== undefined && rawInvoiceId !== null && String(rawInvoiceId).trim() !== '') {
      const parsedInv = Number(rawInvoiceId);
      if (!Number.isInteger(parsedInv) || parsedInv <= 0) {
        throw new HttpError(400, 'Invalid invoice ID.');
      }
      const { rows: invRows } = await db.query('SELECT invoice_id FROM invoices WHERE invoice_id = ? OR invoice_number = ?', [parsedInv, String(parsedInv)]);
      if (!invRows[0]) throw new HttpError(400, 'Referenced invoice does not exist.');
      invoiceId = invRows[0].invoice_id;
    }

    const { rows: debtorRows } = await db.query('SELECT user_id,name,role FROM users WHERE user_id=?', [debtorId]);
    const { rows: creditorRows } = await db.query('SELECT user_id,name,role FROM users WHERE user_id=?', [creditorId]);
    const debtor = debtorRows[0];
    const creditor = creditorRows[0];
    if (!debtor || !creditor) {
      throw new HttpError(400, 'Selected debtor or creditor participant does not exist.');
    }

    // Ownership check: non-admin/non-financier users may only create obligations involving themselves.
    const isPrivileged = ['admin', 'financier'].includes(req.user.role);
    if (!isPrivileged && Number(req.user.sub) !== debtorId && Number(req.user.sub) !== creditorId) {
      throw new HttpError(403, 'You can only create obligations where you are the debtor or creditor.');
    }

    // Duplicate prevention: reject matching active obligation with same parties, amount, currency, type, and ref/due date.
    const { rows: dupCandidates } = await db.query(
      'SELECT * FROM financial_obligations WHERE debtor_id = ? AND creditor_id = ? AND amount = ? AND currency = ? AND obligation_type = ?',
      [debtorId, creditorId, numericAmount, currency, obligationType]
    );
    const normalizedRef = referenceCode.toLowerCase();
    const isDuplicate = dupCandidates.some((existing) => {
      const st = String(existing.status || '').toLowerCase();
      if (existing.is_settled || ['settled', 'rejected', 'cancelled', 'completed'].includes(st)) return false;
      const existingRef = String(existing.reference_code || '').trim().toLowerCase();
      const existingDue = existing.due_date ? String(existing.due_date).slice(0, 10) : '';
      if (normalizedRef && existingRef) return normalizedRef === existingRef;
      if (invoiceId && existing.invoice_id && Number(invoiceId) === Number(existing.invoice_id)) return true;
      return existingDue === (dueDate || '');
    });
    if (isDuplicate) {
      throw new HttpError(409, 'A matching active financial obligation already exists for these participants, amount, and reference/due date.');
    }

    // Only admin/financier may verify an obligation immediately at creation.
    const isVerified = isPrivileged && requestedVerify;
    const status = isVerified ? 'verified' : 'pending';
    const finalRef = referenceCode || `OBL-${Date.now().toString(36).toUpperCase().slice(-6)}`;

    const inserted = await db.query(
      `INSERT INTO financial_obligations(invoice_id,debtor_id,creditor_id,amount,currency,obligation_type,reference_code,notes,due_date,status,verified,created_by)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        invoiceId,
        debtorId,
        creditorId,
        numericAmount,
        currency,
        obligationType,
        finalRef,
        notes || null,
        dueDate || null,
        status,
        isVerified ? 1 : 0,
        req.user.sub,
      ]
    );

    const created = normalizeObligationRow({
      obligation_id: inserted.insertId,
      invoice_id: invoiceId,
      debtor_id: debtorId,
      debtor_name: debtor.name,
      debtor_role: debtor.role,
      creditor_id: creditorId,
      creditor_name: creditor.name,
      creditor_role: creditor.role,
      amount: numericAmount,
      currency,
      obligation_type: obligationType,
      reference_code: finalRef,
      notes: notes || null,
      due_date: dueDate || null,
      status,
      verified: isVerified,
      is_settled: false,
      reserved_batch_id: null,
      created_by: req.user.sub,
      created_at: new Date().toISOString(),
    });

    res.status(201).json({
      item: created,
      notice: isVerified
        ? 'Financial obligation saved and verified for circular netting. No funds were transferred.'
        : 'Financial obligation saved as pending verification. An admin or financier must verify it before netting.',
    });
  })
);

app.post(
  `${prefix}/settlements/obligations/:id/verify`,
  authenticate,
  authorize('admin', 'financier'),
  asyncHandler(async (req, res) => {
    const obligationId = Number(String(req.params.id).replace(/^OBL-/i, ''));
    if (!Number.isInteger(obligationId) || obligationId <= 0) {
      throw new HttpError(400, 'Invalid obligation ID.');
    }
    const { rows } = await db.query('SELECT * FROM financial_obligations WHERE obligation_id = ?', [obligationId]);
    const obl = rows[0];
    if (!obl) throw new HttpError(404, 'Financial obligation not found.');
    const normalized = normalizeObligationRow(obl);
    if (normalized.is_settled) {
      throw new HttpError(409, 'Settled obligations cannot be re-verified.');
    }
    if (['disputed', 'rejected', 'cancelled'].includes(String(normalized.status || '').toLowerCase())) {
      throw new HttpError(409, `Cannot verify an obligation with status "${normalized.status}".`);
    }
    if (normalized.is_reserved) {
      throw new HttpError(409, `Obligation is already reserved in settlement batch SET-${normalized.reserved_batch_id}.`);
    }
    const verifyResult = await db.query(
      `UPDATE financial_obligations
       SET status = 'verified', verified = 1
       WHERE obligation_id = ? AND verified = 0 AND is_settled = 0
         AND reserved_batch_id IS NULL AND LOWER(COALESCE(status, 'pending')) = 'pending'`,
      [obligationId]
    );
    if (verifyResult.affectedRows !== 1) {
      throw new HttpError(409, 'This obligation has changed since it was loaded. Refresh the ledger and try again.');
    }
    res.json({
      item: { ...normalized, status: 'verified', verified: true },
      notice: `Obligation OBL-${obligationId} verified and eligible for circular netting.`,
    });
  })
);

app.post(
  `${prefix}/settlements/calculate`,
  authenticate,
  asyncHandler(async (req, res) => {
    const currency = String(req.body?.currency || 'INR').trim().toUpperCase();
    if (!ALLOWED_CURRENCIES.includes(currency)) {
      throw new HttpError(400, `Unsupported currency. Allowed currencies: ${ALLOWED_CURRENCIES.join(', ')}.`);
    }
    const requestedIds = Array.isArray(req.body?.obligationIds)
      ? req.body.obligationIds.map((id) => Number(String(id).replace(/^OBL-/i, ''))).filter((n) => Number.isInteger(n) && n > 0)
      : null;

    const { map: usersById } = await fetchParticipantDirectoryMap();
    const { rows } = await db.query(
      `SELECT o.*,d.name debtor_name,d.role debtor_role,c.name creditor_name,c.role creditor_role,i.invoice_number
       FROM financial_obligations o
       JOIN users d ON d.user_id=o.debtor_id
       JOIN users c ON c.user_id=o.creditor_id
       LEFT JOIN invoices i ON i.invoice_id=o.invoice_id
       ORDER BY o.created_at DESC`,
      []
    );

    const scoped = rows
      .map(normalizeObligationRow)
      .filter((o) => o.currency === currency)
      .filter((o) => (!requestedIds || requestedIds.length === 0 ? true : requestedIds.includes(Number(o.obligation_id))));

    const rawCalc = calculateNetting(scoped);
    const calculation = decorateCalculation(rawCalc, usersById);

    res.json({
      currency,
      ...calculation,
      notice: 'Proposed circular netting calculation based on verified, unsettled, unreserved obligations. No real funds are transferred.',
    });
  })
);

app.get(
  `${prefix}/settlements/batches`,
  authenticate,
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT DISTINCT b.*,u.name creator_name
       FROM settlement_batches b
       JOIN users u ON u.user_id=b.created_by
       LEFT JOIN settlement_batch_items bi ON bi.batch_id=b.batch_id
       LEFT JOIN financial_obligations o ON o.obligation_id=bi.obligation_id
       WHERE b.created_by=? OR ? IN ('admin','financier')
          OR o.debtor_id=? OR o.creditor_id=?
       ORDER BY b.created_at DESC`,
      [req.user.sub, req.user.role, req.user.sub, req.user.sub]
    );
    if (!rows.length) {
      res.json({ items: [] });
      return;
    }

    // Load participant identities and their individual approval records separately.
    // This avoids treating a batch-wide status as proof that every participant approved.
    const batchIds = rows.map((row) => Number(row.batch_id));
    const placeholders = batchIds.map(() => '?').join(',');
    const { rows: participantRows } = await db.query(
      `SELECT bi.batch_id,o.debtor_id AS participant_id
       FROM settlement_batch_items bi
       JOIN financial_obligations o ON o.obligation_id=bi.obligation_id
       WHERE bi.batch_id IN (${placeholders})
       UNION
       SELECT bi.batch_id,o.creditor_id AS participant_id
       FROM settlement_batch_items bi
       JOIN financial_obligations o ON o.obligation_id=bi.obligation_id
       WHERE bi.batch_id IN (${placeholders})`,
      [...batchIds, ...batchIds]
    );
    const { rows: approvalRows } = await db.query(
      `SELECT batch_id,user_id,decision FROM settlement_batch_approvals
       WHERE batch_id IN (${placeholders})`,
      batchIds
    );

    const participantsByBatch = new Map();
    for (const row of participantRows) {
      const key = Number(row.batch_id);
      if (!participantsByBatch.has(key)) participantsByBatch.set(key, new Set());
      participantsByBatch.get(key).add(Number(row.participant_id));
    }
    const approvalsByBatch = new Map();
    for (const row of approvalRows) {
      const key = Number(row.batch_id);
      if (!approvalsByBatch.has(key)) approvalsByBatch.set(key, new Map());
      approvalsByBatch.get(key).set(Number(row.user_id), String(row.decision).toLowerCase());
    }

    res.json({
      items: rows.map((row) => {
        const id = Number(row.batch_id);
        const participants = participantsByBatch.get(id) || new Set();
        const approvals = approvalsByBatch.get(id) || new Map();
        const approvedCount = [...participants].filter((participantId) => approvals.get(participantId) === 'approved').length;
        return {
          ...row,
          required_approvals: participants.size,
          approved_count: approvedCount,
          current_user_is_participant: participants.has(Number(req.user.sub)),
          current_user_approved: approvals.get(Number(req.user.sub)) === 'approved',
        };
      }),
    });
  })
);

app.post(
  `${prefix}/settlements/batches`,
  authenticate,
  authorize('admin', 'financier'),
  asyncHandler(async (req, res) => {
    const currency = String(req.body?.currency || 'INR').trim().toUpperCase();
    if (!ALLOWED_CURRENCIES.includes(currency)) {
      throw new HttpError(400, `Unsupported currency. Allowed currencies: ${ALLOWED_CURRENCIES.join(', ')}.`);
    }
    const requestedIds = Array.isArray(req.body?.obligationIds)
      ? req.body.obligationIds.map((id) => Number(String(id).replace(/^OBL-/i, ''))).filter((n) => Number.isInteger(n) && n > 0)
      : null;

    const { map: usersById } = await fetchParticipantDirectoryMap();
    const createdBatch = await db.transaction(async (tx) => {
      const idClause = requestedIds && requestedIds.length ? ` AND o.obligation_id IN (${requestedIds.map(() => '?').join(',')})` : '';
      const params = [currency, ...(requestedIds && requestedIds.length ? requestedIds : [])];
      const { rows } = await tx.query(
        `SELECT o.*,d.name debtor_name,d.role debtor_role,c.name creditor_name,c.role creditor_role,i.invoice_number
         FROM financial_obligations o
         JOIN users d ON d.user_id=o.debtor_id
         JOIN users c ON c.user_id=o.creditor_id
         LEFT JOIN invoices i ON i.invoice_id=o.invoice_id
         WHERE o.currency=? AND o.verified=1 AND o.is_settled=0
           AND o.reserved_batch_id IS NULL AND LOWER(COALESCE(o.status,''))='verified'${idClause}
         ORDER BY o.created_at ASC
         FOR UPDATE`,
        params
      );
      const candidates = rows.map(normalizeObligationRow);
      const rawCalc = calculateNetting(candidates);
      if (!rawCalc.includedObligationIds.length) {
        throw new HttpError(409, 'No eligible verified, unsettled, and unreserved obligations are available to create a settlement batch.');
      }
      const calculation = decorateCalculation(rawCalc, usersById);
      const participantsSummary = calculation.participantNetPositions.map((p) => p.participantName).join(', ');
      const insertedBatch = await tx.query(
        `INSERT INTO settlement_batches(created_by,total_amount,gross_amount,savings_amount,currency,transfer_count,participants_summary,status)
         VALUES(?,?,?,?,?,?,?,?)`,
        [req.user.sub, Number(calculation.netAmount), Number(calculation.grossAmount), Number(calculation.savingsAmount), currency, calculation.netTransferCount, participantsSummary, 'proposed']
      );
      const batchId = insertedBatch.insertId;
      const byOblId = new Map(candidates.map((o) => [Number(o.obligation_id), o]));
      for (const oblId of rawCalc.includedObligationIds) {
        const reserveRes = await tx.query(
          `UPDATE financial_obligations SET reserved_batch_id=?,status='reserved'
           WHERE obligation_id=? AND verified=1 AND is_settled=0 AND reserved_batch_id IS NULL AND LOWER(COALESCE(status,''))='verified'`,
          [batchId, Number(oblId)]
        );
        if (reserveRes.affectedRows !== 1) {
          throw new HttpError(409, `Obligation OBL-${oblId} was changed by another request. No batch changes were saved; refresh and recalculate.`);
        }
        await tx.query(
          'INSERT INTO settlement_batch_items(batch_id,obligation_id,included_amount) VALUES(?,?,?)',
          [batchId, Number(oblId), Number(byOblId.get(Number(oblId))?.amount || 0)]
        );
      }
      for (const transfer of calculation.transfers) {
        await tx.query(
          'INSERT INTO settlement_transfers(batch_id,payer_id,payee_id,amount,status) VALUES(?,?,?,?,?)',
          [batchId, Number(transfer.from), Number(transfer.to), Number(transfer.amount), 'proposed']
        );
      }
      return { batchId, calculation, rawCalc, participantsSummary };
    });
    const { batchId, calculation, rawCalc, participantsSummary } = createdBatch;

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'settlement_batch',
        entityId: `SET-${batchId}`,
        eventType: 'SETTLEMENT_BATCH_CREATED',
        actorUserId: req.user.sub,
        details: {
          batchId,
          currency,
          grossAmount: calculation.grossAmount,
          netAmount: calculation.netAmount,
          savingsAmount: calculation.savingsAmount,
          obligationCount: rawCalc.includedObligationIds.length,
          prototypeRecordOnly: true,
        },
      });
    } catch (err) {
      blockchainError = err.message;
    }

    const batchItem = {
      batch_id: batchId,
      created_by: req.user.sub,
      creator_name: req.user.name || 'Participant',
      total_amount: Number(calculation.netAmount),
      gross_amount: Number(calculation.grossAmount),
      savings_amount: Number(calculation.savingsAmount),
      currency,
      transfer_count: calculation.netTransferCount,
      participants_summary: participantsSummary,
      included_obligation_ids: rawCalc.includedObligationIds,
      net_transfers: calculation.transfers,
      status: 'proposed',
      created_at: new Date().toISOString(),
    };

    res.status(201).json({
      item: batchItem,
      calculation,
      reservedObligationIds: rawCalc.includedObligationIds,
      notice: `Settlement batch SET-${batchId} created with ${rawCalc.includedObligationIds.length} reserved verified obligations. No real funds were transferred.`,
      blockchainEvent,
      blockchainError,
    });
  })
);

app.post(
  `${prefix}/settlements/batches/:id/approve`,
  authenticate,
  authorize('farmer', 'buyer', 'transporter', 'warehouse', 'financier', 'admin'),
  asyncHandler(async (req, res) => {
    const batchId = Number(String(req.params.id).replace(/^SET-/i, ''));
    if (!Number.isInteger(batchId) || batchId <= 0) throw new HttpError(400, 'Invalid settlement batch ID.');
    if (req.user.role === 'admin') {
      throw new HttpError(403, 'Administrators cannot approve settlement batches on behalf of participants.');
    }
    const approval = await db.transaction(async (tx) => {
      const { rows: batchRows } = await tx.query('SELECT * FROM settlement_batches WHERE batch_id=? FOR UPDATE', [batchId]);
      const batch = batchRows[0];
      if (!batch) throw new HttpError(404, 'Settlement batch not found.');
      if (!['proposed', 'awaiting_approval', 'approved'].includes(String(batch.status || '').toLowerCase())) {
        throw new HttpError(409, `A ${batch.status} batch cannot receive approvals.`);
      }
      const { rows: participantRows } = await tx.query(
        `SELECT DISTINCT participant_id FROM (
           SELECT o.debtor_id AS participant_id FROM settlement_batch_items bi JOIN financial_obligations o ON o.obligation_id=bi.obligation_id WHERE bi.batch_id=?
           UNION
           SELECT o.creditor_id AS participant_id FROM settlement_batch_items bi JOIN financial_obligations o ON o.obligation_id=bi.obligation_id WHERE bi.batch_id=?
         ) p ORDER BY participant_id`,
        [batchId, batchId]
      );
      const requiredIds = participantRows.map((r) => Number(r.participant_id));
      if (!requiredIds.length) throw new HttpError(409, 'This batch has no linked obligations and cannot be approved.');
      if (!requiredIds.includes(Number(req.user.sub))) {
        throw new HttpError(403, 'Only a debtor or creditor included in this batch can approve it.');
      }
      await tx.query(
        `INSERT INTO settlement_batch_approvals(batch_id,user_id,decision,note)
         VALUES(?,?, 'approved', NULL)
         ON DUPLICATE KEY UPDATE decision='approved',note=NULL,updated_at=CURRENT_TIMESTAMP`,
        [batchId, req.user.sub]
      );
      const { rows: approvedRows } = await tx.query(
        `SELECT user_id FROM settlement_batch_approvals
         WHERE batch_id=? AND decision='approved'`,
        [batchId]
      );
      // Count only approvals belonging to the actual debtor/creditor set.
      const approvedIds = approvedRows.map((r) => Number(r.user_id)).filter((id) => requiredIds.includes(id));
      const allApproved = requiredIds.every((id) => approvedIds.includes(id));
      const nextStatus = allApproved ? 'approved' : 'awaiting_approval';
      await tx.query('UPDATE settlement_batches SET status=? WHERE batch_id=?', [nextStatus, batchId]);
      return { batch, requiredIds, approvedIds, allApproved, nextStatus };
    });

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'settlement_batch', entityId: `SET-${batchId}`, eventType: 'SETTLEMENT_PARTICIPANT_APPROVED',
        actorUserId: req.user.sub,
        details: { batchId, approvedParticipantId: Number(req.user.sub), allParticipantsApproved: approval.allApproved, prototypeRecordOnly: true },
      });
    } catch (err) { blockchainError = err.message; }
    res.json({
      item: { ...approval.batch, status: approval.nextStatus },
      requiredApprovals: approval.requiredIds.length,
      approvedCount: approval.approvedIds.length,
      pendingParticipantIds: approval.requiredIds.filter((id) => !approval.approvedIds.includes(id)),
      requiredApprovals: approval.requiredIds.length,
      approvedCount: approval.approvedIds.length,
      currentUserApproved: true,
      notice: approval.allApproved
        ? 'All required participants have approved this batch. It is ready for admin/financier completion; no funds were transferred.'
        : `Your approval was recorded. ${approval.requiredIds.length - approval.approvedIds.length} participant approval(s) remain. No funds were transferred.`,
      blockchainEvent, blockchainError,
    });
  })
);

app.post(
  `${prefix}/settlements/batches/:id/complete`,
  authenticate,
  authorize('admin', 'financier'),
  asyncHandler(async (req, res) => {
    const batchId = Number(String(req.params.id).replace(/^SET-/i, ''));
    if (!Number.isInteger(batchId) || batchId <= 0) throw new HttpError(400, 'Invalid settlement batch ID.');
    const completed = await db.transaction(async (tx) => {
      const { rows: batchRows } = await tx.query('SELECT * FROM settlement_batches WHERE batch_id=? FOR UPDATE', [batchId]);
      const batch = batchRows[0];
      if (!batch) throw new HttpError(404, 'Settlement batch not found.');
      if (String(batch.status || '').toLowerCase() === 'completed') throw new HttpError(409, 'This settlement batch is already completed.');
      const { rows: participantRows } = await tx.query(
        `SELECT DISTINCT participant_id FROM (
           SELECT o.debtor_id AS participant_id FROM settlement_batch_items bi JOIN financial_obligations o ON o.obligation_id=bi.obligation_id WHERE bi.batch_id=?
           UNION
           SELECT o.creditor_id AS participant_id FROM settlement_batch_items bi JOIN financial_obligations o ON o.obligation_id=bi.obligation_id WHERE bi.batch_id=?
         ) p`,
        [batchId, batchId]
      );
      const requiredIds = participantRows.map((r) => Number(r.participant_id));
      if (!requiredIds.length) throw new HttpError(409, 'This batch has no linked obligations and cannot be completed.');
      const { rows: approvedRows } = await tx.query(
        `SELECT user_id FROM settlement_batch_approvals WHERE batch_id=? AND decision='approved'`, [batchId]
      );
      const approvedIds = approvedRows.map((r) => Number(r.user_id));
      const pendingIds = requiredIds.filter((id) => !approvedIds.includes(id));
      if (pendingIds.length) throw new HttpError(409, `Cannot complete this batch yet. ${pendingIds.length} participant approval(s) are still pending.`);
      if (String(batch.status || '').toLowerCase() !== 'approved') {
        throw new HttpError(409, `Batch must have every participant approval before completion (current status: ${batch.status}).`);
      }
      const { rows: itemRows } = await tx.query('SELECT obligation_id FROM settlement_batch_items WHERE batch_id=?', [batchId]);
      for (const item of itemRows) {
        const upd = await tx.query(
          `UPDATE financial_obligations SET status='settled',is_settled=1,reserved_batch_id=NULL
           WHERE obligation_id=? AND reserved_batch_id=? AND is_settled=0`, [item.obligation_id, batchId]
        );
        if (upd.affectedRows !== 1) throw new HttpError(409, `Linked obligation OBL-${item.obligation_id} is no longer reserved by this batch. Completion was cancelled.`);
      }
      await tx.query("UPDATE settlement_transfers SET status='completed' WHERE batch_id=?", [batchId]);
      await tx.query("UPDATE settlement_batches SET status='completed' WHERE batch_id=?", [batchId]);
      return { batch, itemCount: itemRows.length };
    });

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'settlement_batch', entityId: `SET-${batchId}`, eventType: 'SETTLEMENT_COMPLETED',
        actorUserId: req.user.sub,
        details: { batchId, totalAmount: completed.batch.total_amount, prototypeRecordOnly: true },
      });
    } catch (err) { blockchainError = err.message; }
    res.json({
      item: { ...completed.batch, status: 'completed' },
      notice: `Settlement batch completed and ${completed.itemCount} linked obligation(s) marked settled. This is a prototype milestone only; no funds or tokens were transferred.`,
      blockchainEvent, blockchainError,
    });
  })
);

// Disputes
app.get(
  `${prefix}/disputes`,
  authenticate,
  asyncHandler(async (req, res) => {
    const { rows } = await db.query(
      `SELECT d.*, u.name AS raised_by_name
       FROM disputes d
       LEFT JOIN users u ON u.user_id = d.raised_by
       WHERE d.raised_by = ? OR ? = 'admin'
       ORDER BY d.created_at DESC`,
      [req.user.sub, req.user.role]
    );
    res.json({ items: rows });
  })
);

app.post(
  `${prefix}/disputes`,
  authenticate,
  asyncHandler(async (req, res) => {
    const entityType = String(req.body?.entityType || 'invoice').trim().slice(0, 50);
    const entityId = String(req.body?.entityId || req.body?.ref || '').trim().slice(0, 100);
    const category = String(req.body?.category || 'Dispute Update').trim().slice(0, 80);
    const description = String(req.body?.description || req.body?.summary || '').trim();
    if (!entityId || !description) throw new HttpError(400, 'entityId and description are required.');

    const code = 'DSP-' + Date.now().toString(36).toUpperCase();
    const ins = await db.query(
      `INSERT INTO disputes(dispute_code, raised_by, entity_type, entity_id, category, description)
       VALUES(?,?,?,?,?,?)`,
      [code, req.user.sub, entityType, entityId, category, description]
    );

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'dispute',
        entityId: code,
        eventType: 'DISPUTE_RAISED',
        actorUserId: req.user.sub,
        details: { disputeCode: code, relatedEntityType: entityType, relatedEntityId: entityId, category },
      });
    } catch (err) {
      blockchainError = err.message;
    }

    res.status(201).json({
      item: { dispute_id: ins.insertId, dispute_code: code, entity_type: entityType, entity_id: entityId, category, description, status: 'open' },
      blockchainEvent,
      blockchainError,
    });
  })
);

app.post(
  `${prefix}/disputes/:id/resolve`,
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    const rawId = String(req.params.id);
    const numId = Number(rawId);
    const { rows } = await db.query(
      'SELECT * FROM disputes WHERE dispute_id = ? OR dispute_code = ?',
      [Number.isFinite(numId) ? numId : -1, rawId]
    );
    const dsp = rows[0];
    if (!dsp) throw new HttpError(404, 'Dispute not found.');
    const resolution = String(req.body?.resolution || 'Resolved by administrator').trim();
    await db.query(`UPDATE disputes SET status = 'resolved', resolution = ?, resolved_by = ?, resolved_at = NOW() WHERE dispute_id = ?`, [
      resolution,
      req.user.sub,
      dsp.dispute_id,
    ]);

    let blockchainEvent = null;
    let blockchainError = null;
    try {
      blockchainEvent = await ledger.recordWorkflowEventAndPersist({
        entityType: 'dispute',
        entityId: dsp.dispute_code,
        eventType: 'DISPUTE_RESOLVED',
        actorUserId: req.user.sub,
        details: { disputeCode: dsp.dispute_code, resolvedBy: req.user.sub },
      });
    } catch (err) {
      blockchainError = err.message;
    }

    res.json({ item: { ...dsp, status: 'resolved', resolution }, blockchainEvent, blockchainError });
  })
);

// Admin directory
app.get(
  `${prefix}/admin/participants`,
  authenticate,
  authorize('admin'),
  asyncHandler(async (_req, res) => {
    const { rows } = await db.query(
      'SELECT user_id,name,email,role,phone,address,created_at FROM users ORDER BY user_id ASC'
    );
    res.json({ items: rows });
  })
);

app.use(prefix, notFound);
app.use(errorHandler);
module.exports = app;
