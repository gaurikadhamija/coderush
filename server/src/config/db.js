const mysql = require('mysql2/promise');
const { Pool: PgPool, types: pgTypes } = require('pg');
const bcrypt = require('bcryptjs');
const env = require('./env');

// Return PostgreSQL NUMERIC (1700) and INT8 (20) values as JavaScript numbers to match mysql2 decimalNumbers behavior.
pgTypes.setTypeParser(1700, (val) => (val === null ? null : Number(val)));
pgTypes.setTypeParser(20, (val) => (val === null ? null : Number(val)));

// Seeded in-memory fallback store matching sql/agrisettlex_db.sql.
// Used ONLY when MariaDB/MySQL is unreachable in sandboxed preview environments.
const demoHash = bcrypt.hashSync(process.env.DEMO_PASSWORD || 'Demo@12345', 10);

const memStore = {
  users: [
    { user_id: 5, name: 'Harpreet Singh', email: 'farmer@agrisettlex.demo', password_hash: demoHash, role: 'farmer', phone: '9000000001', address: 'Hapur, Uttar Pradesh', created_at: '2026-11-27T16:12:51.000Z' },
    { user_id: 6, name: 'Ananya Deshmukh', email: 'buyer@agrisettlex.demo', password_hash: demoHash, role: 'buyer', phone: '9000000002', address: 'Meerut, Uttar Pradesh', created_at: '2026-11-27T16:12:51.000Z' },
    { user_id: 7, name: 'Vikram Rathore', email: 'transporter@agrisettlex.demo', password_hash: demoHash, role: 'transporter', phone: '9000000003', address: 'Ghaziabad, Uttar Pradesh', created_at: '2026-11-27T16:12:51.000Z' },
    { user_id: 8, name: 'Siddharth Verma', email: 'admin@agrisettlex.demo', password_hash: demoHash, role: 'admin', phone: '9000000004', address: 'Demo Office', created_at: '2026-11-27T16:12:51.000Z' },
    { user_id: 9, name: 'Meera Nair', email: 'warehouse@agrisettlex.demo', password_hash: demoHash, role: 'warehouse', phone: '9000000014', address: 'AgriSettleX Demo', created_at: '2026-11-27T16:12:51.000Z' },
    { user_id: 10, name: 'Rohan Kulkarni', email: 'financier@agrisettlex.demo', password_hash: demoHash, role: 'financier', phone: '9000000015', address: 'AgriSettleX Demo', created_at: '2026-11-27T16:12:51.000Z' },
    { user_id: 11, name: 'Kavita Menon', email: 'insurer@agrisettlex.demo', password_hash: demoHash, role: 'insurer', phone: '9000000016', address: 'AgriSettleX Demo', created_at: '2026-11-27T16:12:51.000Z' },
  ],
  crop_listings: [
    { listing_id: 1, farmer_id: 5, crop_name: 'Wheat', quantity: 50.0, expected_price: 2500.0, location: 'Hapur, Uttar Pradesh', status: 'sold', created_at: '2026-11-27T16:12:51.000Z' },
  ],
  agreements: [
    { agreement_id: 1, listing_id: 1, farmer_id: 5, buyer_id: 6, agreed_quantity: 50.0, agreed_price: 2500.0, delivery_date: '2026-12-05', status: 'active', document_hash: null, created_at: '2026-11-27T16:12:51.000Z' },
  ],
  invoices: [
    { invoice_id: 1, agreement_id: 1, issuer_id: 5, invoice_number: 'INV-AGX-001', amount: 125000.0, due_date: '2026-12-15', document_hash: null, storage_key: null, original_file_name: null, status: 'pending', created_at: '2026-11-27T16:12:51.000Z' },
  ],
  financial_obligations: [
    {
      obligation_id: 1,
      invoice_id: 1,
      debtor_id: 6,
      creditor_id: 5,
      amount: 125000.0,
      currency: 'INR',
      obligation_type: 'invoice_payable',
      reference_code: 'INV-AGX-001',
      notes: 'Wheat crop invoice payable (50 MT)',
      due_date: '2026-12-15',
      status: 'verified',
      verified: true,
      is_settled: false,
      reserved_batch_id: null,
      created_by: 5,
      created_at: '2026-11-27T16:12:51.000Z',
    },
    {
      obligation_id: 2,
      invoice_id: null,
      debtor_id: 5,
      creditor_id: 7,
      amount: 42000.0,
      currency: 'INR',
      obligation_type: 'freight_fee',
      reference_code: 'FRT-AGX-014',
      notes: 'Hapur to Meerut cold-chain freight haulage',
      due_date: '2026-12-18',
      status: 'verified',
      verified: true,
      is_settled: false,
      reserved_batch_id: null,
      created_by: 7,
      created_at: '2026-11-28T09:30:00.000Z',
    },
    {
      obligation_id: 3,
      invoice_id: null,
      debtor_id: 7,
      creditor_id: 6,
      amount: 28000.0,
      currency: 'INR',
      obligation_type: 'advance_repayment',
      reference_code: 'ADV-AGX-009',
      notes: 'Fuel and dispatch advance repayment',
      due_date: '2026-12-20',
      status: 'verified',
      verified: true,
      is_settled: false,
      reserved_batch_id: null,
      created_by: 6,
      created_at: '2026-11-28T11:15:00.000Z',
    },
    {
      obligation_id: 4,
      invoice_id: null,
      debtor_id: 5,
      creditor_id: 9,
      amount: 18500.0,
      currency: 'INR',
      obligation_type: 'storage_fee',
      reference_code: 'WHR-AGX-004',
      notes: 'Temporary silo grading & storage charge (awaiting verification)',
      due_date: '2026-12-22',
      status: 'pending',
      verified: false,
      is_settled: false,
      reserved_batch_id: null,
      created_by: 9,
      created_at: '2026-11-29T08:00:00.000Z',
    },
  ],
  shipments: [
    { shipment_id: 1, agreement_id: 1, transporter_id: 7, tracking_reference: 'AGX-DEMO-001', dispatch_date: '2026-11-27T21:42:51.000Z', status: 'delivered', created_at: '2026-11-27T16:12:51.000Z' },
  ],
  settlement_batches: [
    {
      batch_id: 1,
      created_by: 8,
      total_amount: 125000.0,
      gross_amount: 125000.0,
      savings_amount: 0.0,
      currency: 'INR',
      transfer_count: 1,
      participants_summary: 'Ananya Deshmukh, Harpreet Singh',
      included_obligation_ids: [],
      net_transfers: [{ from: 6, fromName: 'Ananya Deshmukh', to: 5, toName: 'Harpreet Singh', amount: '125000.00' }],
      status: 'proposed',
      created_at: '2026-11-27T16:12:51.000Z',
    },
  ],
  settlement_batch_items: [],
  settlement_batch_approvals: [],
  settlement_transfers: [],
  disputes: [],
  blockchain_events: [
    { event_id: 1, initiated_by: 8, entity_type: 'invoice', entity_id: 1, event_type: 'INVOICE_CREATED', transaction_hash: null, network_name: 'DEMO_NETWORK', event_status: 'pending', created_at: '2026-11-27T16:12:51.000Z' },
  ],
  blockchain_anchors: [],
  blockchain_workflow_events: [],
};

const memSeq = {
  users: 12,
  crop_listings: 2,
  agreements: 2,
  invoices: 2,
  financial_obligations: 5,
  shipments: 2,
  settlement_batches: 2,
  settlement_batch_items: 1,
  settlement_transfers: 1,
  disputes: 1,
  blockchain_events: 2,
  blockchain_anchors: 1,
  blockchain_workflow_events: 1,
};

function findUser(id) {
  return memStore.users.find((u) => Number(u.user_id) === Number(id));
}

async function executeMemoryQuery(sql, params = []) {
  const s = sql.replace(/\s+/g, ' ').trim();

  if (s === 'SELECT 1') return [{ '1': 1 }];
  if (s === 'SHOW TABLES') return Object.keys(memStore).map((t) => ({ Tables_in_db: t }));

  // Users & Auth
  if (s.startsWith('INSERT INTO users')) {
    const [name, email, password_hash, role, phone, address] = params;
    const existing = memStore.users.find((u) => u.email.toLowerCase() === String(email).toLowerCase());
    if (existing) {
      if (s.includes('ON DUPLICATE KEY UPDATE')) {
        existing.name = name ?? existing.name;
        existing.role = role ?? existing.role;
        existing.password_hash = password_hash ?? existing.password_hash;
        if (phone !== undefined) existing.phone = phone;
        if (address !== undefined) existing.address = address;
        return { insertId: existing.user_id, affectedRows: 1 };
      }
      const err = new Error('Duplicate email');
      err.code = 'ER_DUP_ENTRY';
      throw err;
    }
    const id = memSeq.users++;
    memStore.users.push({
      user_id: id,
      name,
      email: String(email).toLowerCase(),
      password_hash,
      role,
      phone: phone || null,
      address: address || null,
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (s.startsWith('UPDATE users SET name=?,email=?,role=?,password_hash=? WHERE user_id=?')) {
    const [name, email, role, password_hash, userId] = params;
    const u = findUser(userId);
    if (!u) return { affectedRows: 0 };
    u.name = name;
    u.email = String(email).toLowerCase();
    u.role = role;
    u.password_hash = password_hash;
    return { affectedRows: 1 };
  }
  if (s.startsWith("UPDATE users SET password_hash=? WHERE password_hash='DEMO_HASH_REPLACE_BEFORE_LOGIN'")) {
    const [password_hash] = params;
    let count = 0;
    for (const u of memStore.users) {
      if (u.password_hash === 'DEMO_HASH_REPLACE_BEFORE_LOGIN') {
        u.password_hash = password_hash;
        count++;
      }
    }
    return { affectedRows: count };
  }
  if (s.includes('FROM users WHERE LOWER(email)=LOWER(?)')) {
    const email = String(params[0] || '').toLowerCase();
    return memStore.users.filter((u) => u.email.toLowerCase() === email).slice(0, 1);
  }
  if (s.includes('FROM users WHERE user_id=?')) {
    const id = Number(params[0]);
    return memStore.users.filter((u) => Number(u.user_id) === id);
  }

  // Listings
  if (s.startsWith('INSERT INTO crop_listings')) {
    const [farmer_id, crop_name, quantity, expected_price, location, status] = params;
    const id = memSeq.crop_listings++;
    memStore.crop_listings.push({
      listing_id: id,
      farmer_id: Number(farmer_id),
      crop_name,
      quantity: Number(quantity),
      expected_price: Number(expected_price),
      location: location || null,
      status: status || 'available',
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (s.includes('FROM crop_listings l JOIN users u')) {
    const search = String(params[0] || '').toLowerCase();
    const status = params[2];
    return memStore.crop_listings
      .filter((l) => (!search || l.crop_name.toLowerCase().includes(search)) && (!status || l.status === status))
      .map((l) => ({ ...l, farmer_name: findUser(l.farmer_id)?.name || 'AgriSettleX Farmer' }))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (s.includes('FROM crop_listings WHERE listing_id=?') || s.includes('FROM crop_listings WHERE listing_id = ?')) {
    return memStore.crop_listings.filter((l) => Number(l.listing_id) === Number(params[0]));
  }

  // Dashboard metrics
  if (s.includes('FROM crop_listings WHERE farmer_id=?')) {
    const list = memStore.crop_listings.filter((c) => Number(c.farmer_id) === Number(params[0]));
    return [{ total: list.length, quantity: list.reduce((sum, c) => sum + Number(c.quantity || 0), 0) }];
  }
  if (s.includes('FROM invoices WHERE issuer_id=?')) {
    const list = memStore.invoices.filter((i) => Number(i.issuer_id) === Number(params[0]));
    return [{ total: list.length, amount: list.reduce((sum, i) => sum + Number(i.amount || 0), 0) }];
  }
  if (s.includes('FROM financial_obligations WHERE debtor_id=?')) {
    const list = memStore.financial_obligations.filter(
      (o) => Number(o.debtor_id) === Number(params[0]) && ['pending', 'proposed'].includes(o.status)
    );
    return [{ total: list.length, amount: list.reduce((sum, o) => sum + Number(o.amount || 0), 0) }];
  }
  if (s.includes('SELECT COUNT(*) total FROM agreements WHERE farmer_id=? OR buyer_id=?')) {
    const uid = Number(params[0]);
    const list = memStore.agreements.filter((a) => Number(a.farmer_id) === uid || Number(a.buyer_id) === uid);
    return [{ total: list.length }];
  }

  // Safe settlement participant directory (no password_hash, email, or phone)
  if (s.includes('SELECT user_id,name,role,address FROM users')) {
    return memStore.users
      .map(({ user_id, name, role, address }) => ({ user_id, name, role, address }))
      .sort((a, b) => Number(a.user_id) - Number(b.user_id));
  }

  // Admin directory
  if (s.includes('SELECT user_id,name,email,role,phone,address,created_at FROM users')) {
    return memStore.users.map(({ user_id, name, email, role, phone, address, created_at }) => ({
      user_id,
      name,
      email,
      role,
      phone,
      address,
      created_at,
    }));
  }

  // Agreements
  if (s.startsWith('INSERT INTO agreements')) {
    const [listing_id, farmer_id, buyer_id, agreed_quantity, agreed_price, delivery_date, status] = params;
    const id = memSeq.agreements++;
    memStore.agreements.push({
      agreement_id: id,
      listing_id: Number(listing_id),
      farmer_id: Number(farmer_id),
      buyer_id: Number(buyer_id),
      agreed_quantity: Number(agreed_quantity),
      agreed_price: Number(agreed_price),
      delivery_date: delivery_date || null,
      status: status || 'pending',
      document_hash: null,
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (s.includes('FROM agreements a JOIN users f')) {
    const uid = Number(params[0]);
    const role = params[2];
    return memStore.agreements
      .filter((a) => Number(a.farmer_id) === uid || Number(a.buyer_id) === uid || role === 'admin')
      .map((a) => {
        const latestShp = [...memStore.shipments].reverse().find((sh) => Number(sh.agreement_id) === Number(a.agreement_id));
        return {
          ...a,
          farmer_name: findUser(a.farmer_id)?.name || 'Farmer',
          buyer_name: findUser(a.buyer_id)?.name || 'Buyer',
          crop_name: memStore.crop_listings.find((l) => Number(l.listing_id) === Number(a.listing_id))?.crop_name || 'Wheat',
          delivery_status: latestShp?.status || 'pending',
          received_quantity: latestShp?.status === 'delivered' ? Number(a.agreed_quantity) : null,
        };
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (s.includes('FROM agreements WHERE agreement_id = ?')) {
    return memStore.agreements.filter((a) => Number(a.agreement_id) === Number(params[0]));
  }
  if (s.startsWith('UPDATE agreements SET status = ? WHERE agreement_id = ? AND status = ?')) {
    const [status, id, expected] = params;
    const row = memStore.agreements.find((a) => Number(a.agreement_id) === Number(id));
    if (!row || String(row.status) !== String(expected)) return { affectedRows: 0 };
    row.status = status;
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE crop_listings SET quantity = quantity - ? WHERE listing_id = ? AND quantity >= ?')) {
    const [qty, id, minQty] = params;
    const row = memStore.crop_listings.find((l) => Number(l.listing_id) === Number(id));
    if (!row || Number(row.quantity) < Number(minQty)) return { affectedRows: 0 };
    row.quantity = Number(row.quantity) - Number(qty);
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE crop_listings SET status = ? WHERE listing_id = ?')) {
    const [status, id] = params;
    const row = memStore.crop_listings.find((l) => Number(l.listing_id) === Number(id));
    if (!row) return { affectedRows: 0 };
    row.status = status;
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE agreements SET status = ? WHERE agreement_id = ?')) {
    const [status, id] = params;
    const row = memStore.agreements.find((a) => Number(a.agreement_id) === Number(id));
    if (!row) return { affectedRows: 0 };
    row.status = status;
    return { affectedRows: 1 };
  }

  // Invoices
  if (s.includes('WHERE i.invoice_id = ? OR i.invoice_number = ?')) {
    const [idParam, numParam] = params;
    return memStore.invoices
      .filter((i) => Number(i.invoice_id) === Number(idParam) || i.invoice_number === String(numParam))
      .map((i) => {
        const ag = memStore.agreements.find((a) => Number(a.agreement_id) === Number(i.agreement_id)) || {};
        return { ...i, buyer_id: ag.buyer_id, farmer_id: ag.farmer_id };
      });
  }
  if (s.includes('FROM invoices i JOIN agreements a')) {
    const uid = Number(params[0]);
    const role = params[2];
    return memStore.invoices
      .map((i) => {
        const ag = memStore.agreements.find((a) => Number(a.agreement_id) === Number(i.agreement_id)) || {};
        const anchor = memStore.blockchain_anchors.find(
          (ba) => ba.document_hash && i.document_hash && ba.document_hash.toLowerCase() === i.document_hash.toLowerCase()
        );
        return {
          ...i,
          farmer_id: ag.farmer_id,
          buyer_id: ag.buyer_id,
          issuer_name: findUser(i.issuer_id)?.name || 'Farmer',
          buyer_name: findUser(ag.buyer_id)?.name || 'Buyer',
          transaction_hash: anchor?.transaction_hash || null,
          block_number: anchor?.block_number || null,
          contract_address: anchor?.contract_address || null,
          chain_id: anchor?.chain_id || null,
          blockchain_status: anchor?.status || 'not_anchored',
        };
      })
      .filter((i) => Number(i.issuer_id) === uid || Number(i.buyer_id) === uid || role === 'admin' || role === 'financier')
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (s.includes("LOWER(i.invoice_number)=LOWER(?) OR LOWER(COALESCE(i.document_hash,''))=LOWER(?)")) {
    const q1 = String(params[0] || '').toLowerCase();
    const q2 = String(params[1] || '').toLowerCase();
    return memStore.invoices
      .filter(
        (i) =>
          String(i.invoice_number || '').toLowerCase() === q1 ||
          (i.document_hash && String(i.document_hash).toLowerCase() === q2)
      )
      .map((i) => {
        const anchor = memStore.blockchain_anchors.find(
          (ba) => ba.document_hash && i.document_hash && ba.document_hash.toLowerCase() === i.document_hash.toLowerCase()
        );
        return {
          invoice_id: i.invoice_id,
          invoice_number: i.invoice_number,
          amount: i.amount,
          status: i.status,
          document_hash: i.document_hash,
          issuer_name: findUser(i.issuer_id)?.name || 'Farmer',
          blockchain_status: anchor?.status || 'not_anchored',
          transaction_hash: anchor?.transaction_hash || null,
        };
      });
  }
  if (s.includes('FROM invoices WHERE document_hash = ? OR (issuer_id = ? AND invoice_number = ?)')) {
    const [hash, uid, invNum] = params;
    return memStore.invoices.filter(
      (i) =>
        (i.document_hash && i.document_hash.toLowerCase() === String(hash).toLowerCase()) ||
        (Number(i.issuer_id) === Number(uid) && i.invoice_number === invNum)
    );
  }
  if (s.startsWith('INSERT INTO invoices')) {
    const [agreement_id, issuer_id, invoice_number, amount, due_date, document_hash, storage_key, original_file_name, status] = params;
    // Mirror the uq_invoice_document_hash and uq_invoice_issuer_number unique indexes.
    const dupInvoice = memStore.invoices.find(
      (i) =>
        (document_hash && i.document_hash === document_hash) ||
        (Number(i.issuer_id) === Number(issuer_id) && i.invoice_number === invoice_number)
    );
    if (dupInvoice) {
      const err = new Error('Duplicate invoice');
      err.code = 'ER_DUP_ENTRY';
      throw err;
    }
    const id = memSeq.invoices++;
    memStore.invoices.push({
      invoice_id: id,
      agreement_id: Number(agreement_id),
      issuer_id: Number(issuer_id),
      invoice_number,
      amount: Number(amount),
      due_date: due_date || null,
      document_hash: document_hash || null,
      storage_key: storage_key || null,
      original_file_name: original_file_name || null,
      status: status || 'pending',
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (s.includes('FROM invoices WHERE invoice_id = ? OR invoice_number = ?')) {
    const [idParam, numParam] = params;
    return memStore.invoices.filter(
      (i) => Number(i.invoice_id) === Number(idParam) || i.invoice_number === String(numParam)
    );
  }
  if (s.startsWith('UPDATE invoices SET document_hash = ?')) {
    const [hash, num, id] = params;
    const row = memStore.invoices.find((i) => i.invoice_number === String(num) || Number(i.invoice_id) === Number(id));
    if (!row) return { affectedRows: 0 };
    row.document_hash = hash;
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE invoices SET status = ? WHERE invoice_id = ?')) {
    const [status, id] = params;
    const row = memStore.invoices.find((i) => Number(i.invoice_id) === Number(id));
    if (!row) return { affectedRows: 0 };
    row.status = status;
    return { affectedRows: 1 };
  }

  // Shipments
  if (s.startsWith('INSERT INTO shipments')) {
    const [agreement_id, transporter_id, tracking_reference, status] = params;
    const id = memSeq.shipments++;
    memStore.shipments.push({
      shipment_id: id,
      agreement_id: Number(agreement_id),
      transporter_id: transporter_id ? Number(transporter_id) : null,
      tracking_reference,
      dispatch_date: new Date().toISOString(),
      status: status || 'pending',
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (s.includes('WHERE s.shipment_id = ? OR s.tracking_reference = ?')) {
    const [idParam, refParam] = params;
    return memStore.shipments
      .filter((sh) => Number(sh.shipment_id) === Number(idParam) || sh.tracking_reference === String(refParam))
      .map((sh) => {
        const ag = memStore.agreements.find((a) => Number(a.agreement_id) === Number(sh.agreement_id)) || {};
        return { ...sh, buyer_id: ag.buyer_id, farmer_id: ag.farmer_id };
      });
  }
  if (s.includes('FROM shipments s JOIN agreements a')) {
    const uid = Number(params[0]);
    const role = params[3];
    return memStore.shipments
      .map((sh) => {
        const ag = memStore.agreements.find((a) => Number(a.agreement_id) === Number(sh.agreement_id)) || {};
        const listing = memStore.crop_listings.find((l) => Number(l.listing_id) === Number(ag.listing_id)) || {};
        const buyer = findUser(ag.buyer_id) || {};
        return {
          ...sh,
          farmer_id: ag.farmer_id,
          buyer_id: ag.buyer_id,
          agreed_quantity: ag.agreed_quantity || 0,
          delivery_date: ag.delivery_date || null,
          crop_name: listing.crop_name || `Agreement #${sh.agreement_id}`,
          pickup_location: listing.location || 'Origin Farm',
          destination_location: buyer.address || 'Buyer Warehouse',
        };
      })
      .filter(
        (sh) =>
          Number(sh.farmer_id) === uid ||
          Number(sh.buyer_id) === uid ||
          Number(sh.transporter_id) === uid ||
          role === 'admin' ||
          role === 'warehouse' ||
          (role === 'transporter' && !sh.transporter_id)
      )
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (s.includes('FROM shipments WHERE shipment_id = ? OR tracking_reference = ?')) {
    const [idParam, refParam] = params;
    return memStore.shipments.filter(
      (sh) => Number(sh.shipment_id) === Number(idParam) || sh.tracking_reference === String(refParam)
    );
  }
  if (s.startsWith('UPDATE shipments SET transporter_id = ? WHERE shipment_id = ? AND transporter_id IS NULL')) {
    const [transporterId, id] = params;
    const row = memStore.shipments.find((sh) => Number(sh.shipment_id) === Number(id));
    if (!row || row.transporter_id) return { affectedRows: 0 };
    row.transporter_id = Number(transporterId);
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE shipments SET status = ? WHERE shipment_id = ?')) {
    const [status, id] = params;
    const row = memStore.shipments.find((sh) => Number(sh.shipment_id) === Number(id));
    if (!row) return { affectedRows: 0 };
    row.status = status;
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE shipments SET status = ? WHERE agreement_id = ?')) {
    const [status, agId] = params;
    let count = 0;
    memStore.shipments.forEach((sh) => {
      if (Number(sh.agreement_id) === Number(agId)) {
        sh.status = status;
        count++;
      }
    });
    return { affectedRows: count };
  }

  // Financial obligations & Settlement batches
  if (s.includes('FROM financial_obligations WHERE obligation_id = ?')) {
    return memStore.financial_obligations
      .filter((o) => Number(o.obligation_id) === Number(params[0]))
      .map((o) => ({
        ...o,
        debtor_name: findUser(o.debtor_id)?.name || 'Participant',
        debtor_role: findUser(o.debtor_id)?.role || '',
        creditor_name: findUser(o.creditor_id)?.name || 'Participant',
        creditor_role: findUser(o.creditor_id)?.role || '',
      }));
  }
  if (s.includes('FROM financial_obligations WHERE debtor_id = ? AND creditor_id = ? AND amount = ? AND currency = ? AND obligation_type = ?')) {
    const [debtorId, creditorId, amount, currency, obligationType] = params;
    return memStore.financial_obligations.filter(
      (o) =>
        Number(o.debtor_id) === Number(debtorId) &&
        Number(o.creditor_id) === Number(creditorId) &&
        Math.round(Number(o.amount) * 100) === Math.round(Number(amount) * 100) &&
        String(o.currency || 'INR').toUpperCase() === String(currency || 'INR').toUpperCase() &&
        String(o.obligation_type || 'invoice_payable') === String(obligationType || 'invoice_payable') &&
        !o.is_settled &&
        !['settled', 'rejected', 'cancelled', 'completed'].includes(String(o.status || '').toLowerCase())
    );
  }
  if (s.includes('FROM financial_obligations o JOIN users d')) {
    if (s.includes('WHERE o.currency=? AND o.verified=1')) {
      const currency = String(params[0] || 'INR').toUpperCase();
      const idFilter = params.length > 1 ? new Set(params.slice(1).map(Number)) : null;
      return memStore.financial_obligations
        .filter((o) => {
          const st = String(o.status || '').toLowerCase();
          return (
            String(o.currency || 'INR').toUpperCase() === currency &&
            Boolean(o.verified) &&
            !o.is_settled &&
            o.reserved_batch_id == null &&
            st === 'verified' &&
            (!idFilter || idFilter.has(Number(o.obligation_id)))
          );
        })
        .map((o) => ({
          ...o,
          debtor_name: findUser(o.debtor_id)?.name || 'Participant',
          debtor_role: findUser(o.debtor_id)?.role || '',
          creditor_name: findUser(o.creditor_id)?.name || 'Participant',
          creditor_role: findUser(o.creditor_id)?.role || '',
          invoice_number: o.invoice_id
            ? memStore.invoices.find((i) => Number(i.invoice_id) === Number(o.invoice_id))?.invoice_number || `INV-${o.invoice_id}`
            : null,
        }))
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    }
    const uid = Number(params[0]);
    const role = params[2];
    const hasVisibilityFilter = s.includes('WHERE o.debtor_id=?');
    return memStore.financial_obligations
      .filter(
        (o) =>
          !hasVisibilityFilter ||
          Number(o.debtor_id) === uid ||
          Number(o.creditor_id) === uid ||
          ['admin', 'financier'].includes(role)
      )
      .map((o) => ({
        ...o,
        debtor_name: findUser(o.debtor_id)?.name || 'Participant',
        debtor_role: findUser(o.debtor_id)?.role || '',
        creditor_name: findUser(o.creditor_id)?.name || 'Participant',
        creditor_role: findUser(o.creditor_id)?.role || '',
        invoice_number: o.invoice_id
          ? memStore.invoices.find((i) => Number(i.invoice_id) === Number(o.invoice_id))?.invoice_number || `INV-${o.invoice_id}`
          : null,
      }))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (s.startsWith('INSERT INTO financial_obligations')) {
    const [
      invoice_id,
      debtor_id,
      creditor_id,
      amount,
      currency,
      obligation_type,
      reference_code,
      notes,
      due_date,
      status,
      verified,
      created_by,
    ] = params;
    const id = memSeq.financial_obligations++;
    memStore.financial_obligations.push({
      obligation_id: id,
      invoice_id: invoice_id ? Number(invoice_id) : null,
      debtor_id: Number(debtor_id),
      creditor_id: Number(creditor_id),
      amount: Number(amount),
      currency: String(currency || 'INR').toUpperCase(),
      obligation_type: obligation_type || 'invoice_payable',
      reference_code: reference_code || null,
      notes: notes || null,
      due_date: due_date || null,
      status: status || 'pending',
      verified: Boolean(verified),
      is_settled: false,
      reserved_batch_id: null,
      created_by: created_by ? Number(created_by) : null,
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (s.startsWith("UPDATE financial_obligations SET status = 'verified', verified = 1 WHERE obligation_id = ?")) {
    const id = params[0];
    const row = memStore.financial_obligations.find((o) => Number(o.obligation_id) === Number(id));
    if (
      !row ||
      row.verified ||
      row.is_settled ||
      row.reserved_batch_id != null ||
      String(row.status || 'pending').toLowerCase() !== 'pending'
    ) {
      return { affectedRows: 0 };
    }
    row.status = 'verified';
    row.verified = true;
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE financial_obligations SET status = ?, verified = ? WHERE obligation_id = ?')) {
    const [status, verified, id] = params;
    const row = memStore.financial_obligations.find((o) => Number(o.obligation_id) === Number(id));
    if (!row) return { affectedRows: 0 };
    row.status = status;
    row.verified = Boolean(verified);
    return { affectedRows: 1 };
  }
  if (s.startsWith("UPDATE financial_obligations SET reserved_batch_id=?,status='reserved' WHERE obligation_id=?")) {
    const [batchId, id] = params;
    const row = memStore.financial_obligations.find((o) => Number(o.obligation_id) === Number(id));
    if (
      !row ||
      !row.verified ||
      row.is_settled ||
      row.reserved_batch_id != null ||
      String(row.status || '').toLowerCase() !== 'verified'
    ) {
      return { affectedRows: 0 };
    }
    row.reserved_batch_id = Number(batchId);
    row.status = 'reserved';
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE financial_obligations SET reserved_batch_id = ?, status = ? WHERE obligation_id = ?')) {
    const [batchId, status, id] = params;
    const row = memStore.financial_obligations.find((o) => Number(o.obligation_id) === Number(id));
    if (!row || row.reserved_batch_id != null || row.is_settled) return { affectedRows: 0 };
    row.reserved_batch_id = Number(batchId);
    row.status = status;
    return { affectedRows: 1 };
  }
  if (s.startsWith("UPDATE financial_obligations SET status='settled',is_settled=1,reserved_batch_id=NULL WHERE obligation_id=?")) {
    const [oblId, batchId] = params;
    const row = memStore.financial_obligations.find((o) => Number(o.obligation_id) === Number(oblId));
    if (!row || Number(row.reserved_batch_id) !== Number(batchId) || row.is_settled) {
      return { affectedRows: 0 };
    }
    row.status = 'settled';
    row.is_settled = true;
    row.reserved_batch_id = null;
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE financial_obligations SET status = ?, is_settled = ? WHERE reserved_batch_id = ?')) {
    const [status, isSettled, batchId] = params;
    let count = 0;
    memStore.financial_obligations.forEach((o) => {
      if (Number(o.reserved_batch_id) === Number(batchId)) {
        o.status = status;
        o.is_settled = Boolean(isSettled);
        count++;
      }
    });
    return { affectedRows: count };
  }
  if (s.startsWith('INSERT INTO settlement_batches')) {
    const [
      created_by,
      total_amount,
      gross_amount,
      savings_amount,
      currency,
      transfer_count,
      participants_summary,
      status,
    ] = params;
    const id = memSeq.settlement_batches++;
    memStore.settlement_batches.push({
      batch_id: id,
      created_by: Number(created_by),
      total_amount: Number(total_amount || 0),
      gross_amount: Number(gross_amount || 0),
      savings_amount: Number(savings_amount || 0),
      currency: String(currency || 'INR').toUpperCase(),
      transfer_count: Number(transfer_count || 0),
      participants_summary: participants_summary || '',
      included_obligation_ids: [],
      net_transfers: [],
      status: status || 'proposed',
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }
  if (s.startsWith('INSERT INTO settlement_batch_items')) {
    const [batch_id, obligation_id, included_amount] = params;
    const id = memSeq.settlement_batch_items++;
    memStore.settlement_batch_items.push({
      item_id: id,
      batch_id: Number(batch_id),
      obligation_id: Number(obligation_id),
      included_amount: Number(included_amount || 0),
    });
    const batch = memStore.settlement_batches.find((b) => Number(b.batch_id) === Number(batch_id));
    if (batch) {
      batch.included_obligation_ids = batch.included_obligation_ids || [];
      if (!batch.included_obligation_ids.includes(Number(obligation_id))) {
        batch.included_obligation_ids.push(Number(obligation_id));
      }
    }
    return { insertId: id, affectedRows: 1 };
  }
  if (s.startsWith('INSERT INTO settlement_transfers')) {
    const [batch_id, payer_id, payee_id, amount, status] = params;
    const id = memSeq.settlement_transfers++;
    memStore.settlement_transfers.push({
      transfer_id: id,
      batch_id: Number(batch_id),
      payer_id: Number(payer_id),
      payee_id: Number(payee_id),
      amount: Number(amount || 0),
      status: status || 'proposed',
      created_at: new Date().toISOString(),
    });
    const batch = memStore.settlement_batches.find((b) => Number(b.batch_id) === Number(batch_id));
    if (batch) {
      batch.net_transfers = batch.net_transfers || [];
      batch.net_transfers.push({
        from: Number(payer_id),
        fromName: findUser(payer_id)?.name || `User #${payer_id}`,
        to: Number(payee_id),
        toName: findUser(payee_id)?.name || `User #${payee_id}`,
        amount: Number(amount || 0).toFixed(2),
      });
    }
    return { insertId: id, affectedRows: 1 };
  }
  if (s.includes('SELECT bi.batch_id,o.debtor_id AS participant_id FROM settlement_batch_items bi')) {
    const half = Math.floor(params.length / 2);
    const idSet = new Set(params.slice(0, half).map(Number));
    const seen = new Set();
    const out = [];
    for (const it of memStore.settlement_batch_items) {
      if (!idSet.has(Number(it.batch_id))) continue;
      const obl = memStore.financial_obligations.find((o) => Number(o.obligation_id) === Number(it.obligation_id));
      if (!obl) continue;
      for (const pid of [Number(obl.debtor_id), Number(obl.creditor_id)]) {
        const key = `${it.batch_id}:${pid}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ batch_id: Number(it.batch_id), participant_id: pid });
        }
      }
    }
    return out;
  }
  if (s.includes('SELECT DISTINCT participant_id FROM (') && s.includes('settlement_batch_items bi')) {
    const batchId = Number(params[0]);
    const pids = new Set();
    for (const it of memStore.settlement_batch_items) {
      if (Number(it.batch_id) !== batchId) continue;
      const obl = memStore.financial_obligations.find((o) => Number(o.obligation_id) === Number(it.obligation_id));
      if (!obl) continue;
      pids.add(Number(obl.debtor_id));
      pids.add(Number(obl.creditor_id));
    }
    return [...pids].sort((a, b) => a - b).map((participant_id) => ({ participant_id }));
  }
  if (s.includes('FROM settlement_batch_approvals') && s.startsWith('SELECT batch_id,user_id,decision')) {
    const idSet = new Set(params.map(Number));
    return memStore.settlement_batch_approvals.filter((a) => idSet.has(Number(a.batch_id)));
  }
  if (s.includes('FROM settlement_batch_approvals') && s.startsWith('SELECT user_id')) {
    const batchId = Number(params[0]);
    return memStore.settlement_batch_approvals
      .filter((a) => Number(a.batch_id) === batchId && String(a.decision).toLowerCase() === 'approved')
      .map((a) => ({ user_id: Number(a.user_id) }));
  }
  if (s.startsWith('INSERT INTO settlement_batch_approvals')) {
    const [batchId, userId] = params;
    const existing = memStore.settlement_batch_approvals.find(
      (a) => Number(a.batch_id) === Number(batchId) && Number(a.user_id) === Number(userId)
    );
    if (existing) {
      existing.decision = 'approved';
      existing.note = null;
      existing.updated_at = new Date().toISOString();
    } else {
      memStore.settlement_batch_approvals.push({
        batch_id: Number(batchId),
        user_id: Number(userId),
        decision: 'approved',
        note: null,
        updated_at: new Date().toISOString(),
      });
    }
    return { insertId: 0, affectedRows: 1 };
  }
  if (s.includes('FROM settlement_batch_items WHERE batch_id = ?') || s.includes('FROM settlement_batch_items WHERE batch_id=?')) {
    return memStore.settlement_batch_items.filter((it) => Number(it.batch_id) === Number(params[0]));
  }
  if (s.includes('FROM settlement_transfers t JOIN users p')) {
    return memStore.settlement_transfers
      .filter((tr) => Number(tr.batch_id) === Number(params[0]))
      .map((tr) => ({
        ...tr,
        payer_name: findUser(tr.payer_id)?.name || `User #${tr.payer_id}`,
        payee_name: findUser(tr.payee_id)?.name || `User #${tr.payee_id}`,
      }));
  }
  if (s.includes('FROM settlement_batches b JOIN users u')) {
    const uid = Number(params[0]);
    const role = params[1];
    return memStore.settlement_batches
      .filter((b) => {
        if (Number(b.created_by) === uid || ['admin', 'financier'].includes(role)) return true;
        return memStore.settlement_batch_items.some((it) => {
          if (Number(it.batch_id) !== Number(b.batch_id)) return false;
          const obl = memStore.financial_obligations.find((o) => Number(o.obligation_id) === Number(it.obligation_id));
          return obl && (Number(obl.debtor_id) === uid || Number(obl.creditor_id) === uid);
        });
      })
      .map((b) => {
        const items = memStore.settlement_batch_items.filter((it) => Number(it.batch_id) === Number(b.batch_id));
        const transfers = memStore.settlement_transfers
          .filter((tr) => Number(tr.batch_id) === Number(b.batch_id))
          .map((tr) => ({
            from: tr.payer_id,
            fromName: findUser(tr.payer_id)?.name || `User #${tr.payer_id}`,
            to: tr.payee_id,
            toName: findUser(tr.payee_id)?.name || `User #${tr.payee_id}`,
            amount: Number(tr.amount || 0).toFixed(2),
          }));
        return {
          ...b,
          creator_name: findUser(b.created_by)?.name || 'Admin',
          gross_amount: b.gross_amount ?? b.total_amount ?? 0,
          savings_amount: b.savings_amount ?? 0,
          currency: b.currency || 'INR',
          transfer_count: transfers.length || b.transfer_count || 0,
          included_obligation_ids: items.length ? items.map((it) => it.obligation_id) : (b.included_obligation_ids || []),
          net_transfers: transfers.length ? transfers : (b.net_transfers || []),
        };
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (s.includes('FROM settlement_batches WHERE batch_id = ?') || s.includes('FROM settlement_batches WHERE batch_id=?')) {
    return memStore.settlement_batches.filter((b) => Number(b.batch_id) === Number(params[0]));
  }
  if (s.startsWith("UPDATE settlement_batches SET status='completed' WHERE batch_id=?")) {
    const row = memStore.settlement_batches.find((b) => Number(b.batch_id) === Number(params[0]));
    if (!row) return { affectedRows: 0 };
    row.status = 'completed';
    return { affectedRows: 1 };
  }
  if (s.startsWith('UPDATE settlement_batches SET status = ? WHERE batch_id = ?') || s.startsWith('UPDATE settlement_batches SET status=? WHERE batch_id=?')) {
    const [status, id] = params;
    const row = memStore.settlement_batches.find((b) => Number(b.batch_id) === Number(id));
    if (!row) return { affectedRows: 0 };
    row.status = status;
    return { affectedRows: 1 };
  }
  if (s.startsWith("UPDATE settlement_transfers SET status='completed' WHERE batch_id=?")) {
    const batchId = params[0];
    let count = 0;
    memStore.settlement_transfers.forEach((tr) => {
      if (Number(tr.batch_id) === Number(batchId)) {
        tr.status = 'completed';
        count++;
      }
    });
    return { affectedRows: count };
  }
  if (s.startsWith('UPDATE settlement_transfers SET status = ? WHERE batch_id = ?')) {
    const [status, batchId] = params;
    let count = 0;
    memStore.settlement_transfers.forEach((tr) => {
      if (Number(tr.batch_id) === Number(batchId)) {
        tr.status = status;
        count++;
      }
    });
    return { affectedRows: count };
  }

  // Disputes
  if (s.includes('FROM disputes d LEFT JOIN users u')) {
    const uid = Number(params[0]);
    const role = params[1];
    return memStore.disputes
      .filter((d) => Number(d.raised_by) === uid || role === 'admin')
      .map((d) => ({ ...d, raised_by_name: findUser(d.raised_by)?.name || 'User' }))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (s.startsWith('INSERT INTO disputes')) {
    const [dispute_code, raised_by, entity_type, entity_id, category, description] = params;
    const id = memSeq.disputes++;
    const item = {
      dispute_id: id,
      dispute_code,
      raised_by: Number(raised_by),
      entity_type,
      entity_id,
      category,
      description,
      status: 'open',
      resolution: null,
      resolved_by: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
    };
    memStore.disputes.push(item);
    return { insertId: id, affectedRows: 1 };
  }
  if (s.includes('FROM disputes WHERE dispute_id = ? OR dispute_code = ?')) {
    const [idParam, codeParam] = params;
    return memStore.disputes.filter(
      (d) => Number(d.dispute_id) === Number(idParam) || d.dispute_code === String(codeParam)
    );
  }
  if (s.startsWith("UPDATE disputes SET status = 'resolved'")) {
    const [resolution, resolved_by, id] = params;
    const row = memStore.disputes.find((d) => Number(d.dispute_id) === Number(id));
    if (!row) return { affectedRows: 0 };
    row.status = 'resolved';
    row.resolution = resolution;
    row.resolved_by = Number(resolved_by);
    row.resolved_at = new Date().toISOString();
    return { affectedRows: 1 };
  }

  // Blockchain summary metrics
  if (s.includes('FROM blockchain_anchors WHERE anchored_by = ?')) {
    const uid = Number(params[0]);
    const isAdmin = Number(params[1]) === 1;
    const rows = memStore.blockchain_anchors.filter((a) => isAdmin || Number(a.anchored_by) === uid);
    return [
      {
        total: rows.length,
        confirmed: rows.filter((r) => r.status === 'confirmed').length,
        pending: rows.filter((r) => r.status === 'pending').length,
        failed: rows.filter((r) => r.status === 'failed').length,
      },
    ];
  }
  if (s.includes('FROM blockchain_workflow_events WHERE actor_user_id = ?')) {
    const uid = Number(params[0]);
    const isAdmin = Number(params[1]) === 1;
    const rows = memStore.blockchain_workflow_events.filter((w) => isAdmin || Number(w.actor_user_id) === uid);
    return [
      {
        total: rows.length,
        confirmed: rows.filter((r) => r.status === 'confirmed').length,
        pending: rows.filter((r) => r.status === 'pending').length,
        failed: rows.filter((r) => r.status === 'failed').length,
      },
    ];
  }
  if (s.includes('FROM blockchain_events WHERE initiated_by = ?')) {
    const uid = Number(params[0]);
    const isAdmin = Number(params[1]) === 1;
    const rows = memStore.blockchain_events.filter((e) => isAdmin || Number(e.initiated_by) === uid);
    return [
      {
        total: rows.length,
        pending: rows.filter((r) => r.event_status === 'pending').length,
        failed: rows.filter((r) => ['failed', 'rejected'].includes(r.event_status)).length,
      },
    ];
  }
  if (s.includes('FROM invoices i LEFT JOIN blockchain_anchors ba')) {
    const uid = Number(params[0]);
    const isAdmin = Number(params[1]) === 1;
    const confirmedHashes = new Set(
      memStore.blockchain_anchors.filter((a) => a.status === 'confirmed').map((a) => a.document_hash.toLowerCase())
    );
    const unanchored = memStore.invoices.filter(
      (i) =>
        (isAdmin || Number(i.issuer_id) === uid) &&
        (!i.document_hash || !confirmedHashes.has(i.document_hash.toLowerCase()))
    );
    return [{ total: unanchored.length }];
  }

  // Blockchain anchors, workflow events, audit events
  if (s.startsWith('INSERT INTO blockchain_events')) {
    const isSeven = params.length >= 7;
    const initiated_by = params[0];
    const entity_type = params[1];
    const entity_id = params[2];
    const event_type = params[3];
    const transaction_hash = isSeven ? params[4] : null;
    const network_name = isSeven ? params[5] : params[4];
    const event_status = isSeven ? params[6] : params[5];
    const id = memSeq.blockchain_events++;
    memStore.blockchain_events.push({
      event_id: id,
      initiated_by,
      entity_type,
      entity_id,
      event_type,
      transaction_hash,
      network_name,
      event_status,
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }

  if (s.includes('FROM blockchain_anchors a') && s.includes('FROM blockchain_workflow_events w')) {
    const uid = Number(params[0]);
    const role = params[1];
    const isAdmin = role === 'admin';
    const anchors = memStore.blockchain_anchors
      .filter((a) => isAdmin || Number(a.anchored_by) === uid)
      .map((a) => ({
        record_key: `ANC-${a.id}`,
        record_type: 'anchor',
        actor_user_id: a.anchored_by,
        actor_name: findUser(a.anchored_by)?.name || 'Participant',
        entity_type: a.entity_type,
        entity_id: a.entity_id,
        event_type: `DOCUMENT_ANCHORED:${String(a.entity_type).toUpperCase()}`,
        fingerprint: a.document_hash,
        transaction_hash: a.transaction_hash,
        block_number: a.block_number,
        contract_address: a.contract_address,
        chain_id: a.chain_id,
        network_name: 'Polygon Amoy',
        status: a.status,
        created_at: a.created_at,
      }));
    const workflows = memStore.blockchain_workflow_events
      .filter((w) => isAdmin || Number(w.actor_user_id) === uid)
      .map((w) => ({
        record_key: `WFL-${w.id}`,
        record_type: 'workflow_event',
        actor_user_id: w.actor_user_id,
        actor_name: findUser(w.actor_user_id)?.name || 'Participant',
        entity_type: w.entity_type,
        entity_id: w.entity_id,
        event_type: w.event_type,
        fingerprint: w.event_hash,
        transaction_hash: w.transaction_hash,
        block_number: w.block_number,
        contract_address: null,
        chain_id: w.chain_id,
        network_name: 'Polygon Amoy',
        status: w.status,
        created_at: w.created_at,
      }));
    const audits = memStore.blockchain_events
      .filter((e) => isAdmin || Number(e.initiated_by) === uid)
      .map((e) => ({
        record_key: `AUD-${e.event_id}`,
        record_type: 'audit',
        actor_user_id: e.initiated_by,
        actor_name: findUser(e.initiated_by)?.name || 'System',
        entity_type: e.entity_type,
        entity_id: String(e.entity_id),
        event_type: e.event_type,
        fingerprint: null,
        transaction_hash: e.transaction_hash,
        block_number: null,
        contract_address: null,
        chain_id: null,
        network_name: e.network_name,
        status: e.event_status,
        created_at: e.created_at,
      }));
    return [...anchors, ...workflows, ...audits].sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).slice(0, 150);
  }

  if (s.startsWith('INSERT INTO blockchain_anchors')) {
    const isFailed = s.includes("'failed'");
    if (isFailed) {
      const [entity_type, entity_id, document_hash, chain_id, contract_address, transaction_hash, anchored_by] = params;
      const existing = memStore.blockchain_anchors.find((a) => a.document_hash === document_hash);
      if (existing) {
        Object.assign(existing, {
          chain_id,
          contract_address,
          transaction_hash,
          block_number: null,
          anchored_by,
          status: 'failed',
          confirmed_at: null,
        });
        return { insertId: existing.id, affectedRows: 1 };
      }
      const id = memSeq.blockchain_anchors++;
      memStore.blockchain_anchors.push({
        id,
        entity_type,
        entity_id,
        document_hash,
        chain_id,
        contract_address,
        transaction_hash,
        block_number: null,
        anchored_by,
        status: 'failed',
        created_at: new Date().toISOString(),
        confirmed_at: null,
      });
      return { insertId: id, affectedRows: 1 };
    }
    const [entity_type, entity_id, document_hash, chain_id, contract_address, transaction_hash, block_number, anchored_by] = params;
    const existing = memStore.blockchain_anchors.find((a) => a.document_hash === document_hash);
    if (existing) {
      Object.assign(existing, {
        entity_type,
        entity_id,
        chain_id,
        contract_address,
        transaction_hash,
        block_number,
        anchored_by,
        status: 'confirmed',
        confirmed_at: new Date().toISOString(),
      });
      return { insertId: existing.id, affectedRows: 1 };
    }
    const id = memSeq.blockchain_anchors++;
    memStore.blockchain_anchors.push({
      id,
      entity_type,
      entity_id,
      document_hash,
      chain_id,
      contract_address,
      transaction_hash,
      block_number,
      anchored_by,
      status: 'confirmed',
      created_at: new Date().toISOString(),
      confirmed_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }

  if (s.startsWith('INSERT INTO blockchain_workflow_events')) {
    const isFailed = s.includes("'failed'");
    if (isFailed) {
      const [event_type, entity_type, entity_id, event_hash, chain_id, transaction_hash, actor_user_id] = params;
      const existing = memStore.blockchain_workflow_events.find((w) => w.event_hash === event_hash);
      if (existing) {
        Object.assign(existing, { chain_id, transaction_hash, block_number: null, status: 'failed' });
        return { insertId: existing.id, affectedRows: 1 };
      }
      const id = memSeq.blockchain_workflow_events++;
      memStore.blockchain_workflow_events.push({
        id,
        event_type,
        entity_type,
        entity_id,
        event_hash,
        chain_id,
        transaction_hash,
        block_number: null,
        actor_user_id,
        status: 'failed',
        created_at: new Date().toISOString(),
      });
      return { insertId: id, affectedRows: 1 };
    }
    const [event_type, entity_type, entity_id, event_hash, chain_id, transaction_hash, block_number, actor_user_id] = params;
    const existing = memStore.blockchain_workflow_events.find((w) => w.event_hash === event_hash);
    if (existing) {
      Object.assign(existing, { chain_id, transaction_hash, block_number, status: 'confirmed' });
      return { insertId: existing.id, affectedRows: 1 };
    }
    const id = memSeq.blockchain_workflow_events++;
    memStore.blockchain_workflow_events.push({
      id,
      event_type,
      entity_type,
      entity_id,
      event_hash,
      chain_id,
      transaction_hash,
      block_number,
      actor_user_id,
      status: 'confirmed',
      created_at: new Date().toISOString(),
    });
    return { insertId: id, affectedRows: 1 };
  }

  if (s.includes('FROM blockchain_anchors WHERE document_hash = ?')) {
    return memStore.blockchain_anchors.filter((a) => a.document_hash === params[0]).slice(-1);
  }
  if (s.includes('FROM blockchain_workflow_events WHERE event_hash = ?')) {
    return memStore.blockchain_workflow_events.filter((w) => w.event_hash === params[0]).slice(0, 1);
  }

  return [];
}

const TABLE_PRIMARY_KEYS = {
  users: 'user_id',
  crop_listings: 'listing_id',
  agreements: 'agreement_id',
  shipments: 'shipment_id',
  delivery_confirmations: 'confirmation_id',
  invoices: 'invoice_id',
  invoice_checks: 'check_id',
  financial_obligations: 'obligation_id',
  settlement_batches: 'batch_id',
  settlement_batch_items: 'item_id',
  settlement_transfers: 'transfer_id',
  passport_credentials: 'credential_id',
  weather_records: 'weather_id',
  weather_alerts: 'alert_id',
  blockchain_events: 'event_id',
  blockchain_anchors: 'id',
  blockchain_workflow_events: 'id',
  disputes: 'dispute_id',
};

function replaceQuestionPlaceholders(sql) {
  let out = '';
  let idx = 1;
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
      continue;
    }
    if (ch === '?' && !inSingleQuote) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function convertMySqlToPg(sql, params = []) {
  const trimmed = sql.replace(/\s+/g, ' ').trim();

  if (/^SHOW TABLES$/i.test(trimmed)) {
    return {
      pgSql: `SELECT table_name AS "Tables_in_db" FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
      pgParams: [],
      isSelect: true,
    };
  }

  if (/FROM INFORMATION_SCHEMA\.COLUMNS WHERE TABLE_SCHEMA = \? AND TABLE_NAME = \?/i.test(trimmed)) {
    return {
      pgSql: `SELECT column_name AS "COLUMN_NAME" FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
      pgParams: [params[1]],
      isSelect: true,
    };
  }

  let s = sql;
  let nextParams = params;

  // Map MySQL-specific casts and UNION NULL types to explicit PostgreSQL types.
  s = s.replace(/CAST\(\s*([a-zA-Z0-9_.]+)\s+AS\s+CHAR\s*\)/gi, 'CAST($1 AS TEXT)');
  s = s.replace(/\bNULL\s+AS\s+contract_address\b/gi, 'CAST(NULL AS VARCHAR(42)) AS contract_address');
  s = s.replace(/\bNULL\s+AS\s+fingerprint\b/gi, 'CAST(NULL AS TEXT) AS fingerprint');
  s = s.replace(/\bNULL\s+AS\s+block_number\b/gi, 'CAST(NULL AS BIGINT) AS block_number');
  s = s.replace(/\bNULL\s+AS\s+chain_id\b/gi, 'CAST(NULL AS BIGINT) AS chain_id');
  s = s.replace(/\bLIKE\b/gi, 'ILIKE');

  // Handle MySQL ON DUPLICATE KEY UPDATE upserts for PostgreSQL tables.
  if (/ON\s+DUPLICATE\s+KEY\s+UPDATE/i.test(s)) {
    if (/INSERT\s+INTO\s+users\b/i.test(s)) {
      s = s.replace(
        /ON\s+DUPLICATE\s+KEY\s+UPDATE[\s\S]*$/i,
        'ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, name = EXCLUDED.name RETURNING user_id AS insert_id'
      );
    } else if (/INSERT\s+INTO\s+blockchain_anchors\b/i.test(s)) {
      s = s.replace(
        /ON\s+DUPLICATE\s+KEY\s+UPDATE[\s\S]*$/i,
        'ON CONFLICT (document_hash) DO UPDATE SET entity_type = EXCLUDED.entity_type, entity_id = EXCLUDED.entity_id, chain_id = EXCLUDED.chain_id, contract_address = EXCLUDED.contract_address, transaction_hash = EXCLUDED.transaction_hash, block_number = EXCLUDED.block_number, anchored_by = EXCLUDED.anchored_by, status = EXCLUDED.status, confirmed_at = EXCLUDED.confirmed_at RETURNING id AS insert_id'
      );
    } else if (/INSERT\s+INTO\s+blockchain_workflow_events\b/i.test(s)) {
      s = s.replace(
        /ON\s+DUPLICATE\s+KEY\s+UPDATE[\s\S]*$/i,
        'ON CONFLICT (event_hash) DO UPDATE SET chain_id = EXCLUDED.chain_id, transaction_hash = EXCLUDED.transaction_hash, block_number = EXCLUDED.block_number, status = EXCLUDED.status RETURNING id AS insert_id'
      );
    }
  }

  let pgSql = replaceQuestionPlaceholders(s);
  // Ensure PostgreSQL can infer parameter type when `? IS NULL` receives null.
  pgSql = pgSql.replace(/(\$[0-9]+)\s+IS\s+NULL/gi, 'CAST($1 AS TEXT) IS NULL');

  const isSelect = /^(SELECT|WITH)\b/i.test(trimmed);
  const insertMatch = trimmed.match(/^INSERT\s+(?:IGNORE\s+)?INTO\s+([a-zA-Z0-9_]+)/i);
  if (insertMatch && !/\bRETURNING\b/i.test(pgSql)) {
    const pk = TABLE_PRIMARY_KEYS[insertMatch[1].toLowerCase()];
    if (pk) {
      pgSql = `${pgSql.trim().replace(/;$/, '')} RETURNING ${pk} AS insert_id`;
    }
  }

  return { pgSql, pgParams: nextParams, isSelect };
}

let realPool = null;
let pgPool = null;

const hasExplicitMysql = Boolean(process.env.DB_HOST && process.env.DB_USER);

function isPostgresConfigured() {
  return (
    process.env.DB_MODE !== 'memory' &&
    Boolean(process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_DB_NAME)
  );
}

// The in-memory store contains demo accounts (including an admin) with a well-known password.
// Never allow it in production. In non-production preview environments (where direct TCP
// to MySQL/MariaDB on 127.0.0.1:3306 is unavailable), allow falling back when DB is unreachable.
function memoryFallbackAllowed() {
  return env.nodeEnv !== 'production' || process.env.DB_ALLOW_MEMORY_FALLBACK === 'true' || process.env.DB_MODE === 'memory';
}
if (process.env.DB_MODE === 'memory' && env.nodeEnv === 'production') {
  console.warn('[AgriSettleX DB] DB_MODE=memory is active in production; data is non-persistent and will reset on restart.');
}
let useMemoryFallback =
  process.env.DB_MODE === 'memory' ||
  (!isPostgresConfigured() && !hasExplicitMysql && memoryFallbackAllowed());
let fallbackReason =
  process.env.DB_MODE === 'memory'
    ? 'DB_MODE=memory configured'
    : useMemoryFallback
      ? 'No external database configured (development preview)'
      : null;
if (useMemoryFallback) {
  console.warn(`[AgriSettleX DB] Using non-persistent in-memory database (${fallbackReason}).`);
}

function getPgPool() {
  if (!pgPool) {
    pgPool = new PgPool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 15000,
    });
    pgPool.on('error', (err) => {
      console.error('[AgriSettleX DB] Unexpected error on idle PostgreSQL pool client:', err);
    });
  }
  return pgPool;
}

function getRealPool() {
  if (!realPool) {
    realPool = mysql.createPool({
      host: env.dbHost,
      port: env.dbPort,
      database: env.dbName,
      user: env.dbUser,
      password: env.dbPassword,
      waitForConnections: true,
      connectionLimit: 12,
      queueLimit: 0,
      connectTimeout: 2500,
      decimalNumbers: true,
      timezone: 'Z',
    });
  }
  return realPool;
}

function isConnectivityError(err) {
  const codes = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'EHOSTUNREACH', 'PROTOCOL_CONNECTION_LOST']);
  return codes.has(err?.code) || String(err?.message || '').includes('ECONNREFUSED');
}

async function runPgSql(sql, params = []) {
  const { pgSql, pgParams, isSelect } = convertMySqlToPg(sql, params);
  const res = await getPgPool().query(pgSql, pgParams);
  if (isSelect || res.command === 'SELECT') {
    return [res.rows, res.fields];
  }
  return [
    {
      insertId: res.rows?.[0]?.insert_id,
      affectedRows: res.rowCount ?? 0,
    },
    res.fields,
  ];
}

async function runSql(sql, params = [], method = 'execute') {
  if (process.env.DB_MODE === 'memory' || useMemoryFallback) {
    return [await executeMemoryQuery(sql, params)];
  }
  if (isPostgresConfigured()) {
    return await runPgSql(sql, params);
  }
  try {
    return await getRealPool()[method](sql, params);
  } catch (err) {
    if (memoryFallbackAllowed() && isConnectivityError(err)) {
      useMemoryFallback = true;
      fallbackReason = `${err.code || err.message} (${env.dbHost}:${env.dbPort})`;
      console.warn(`[AgriSettleX DB] Persistent database unreachable (${fallbackReason}); using non-persistent in-memory fallback.`);
      return [await executeMemoryQuery(sql, params)];
    }
    throw err;
  }
}

const pool = {
  execute: (sql, params = []) => runSql(sql, params, 'execute'),
  query: (sql, params = []) => runSql(sql, params, 'query'),
  end: async () => {
    if (realPool) {
      await realPool.end();
      realPool = null;
    }
    if (pgPool) {
      await pgPool.end();
      pgPool = null;
    }
  },
};

async function query(sql, params = []) {
  const [rows] = await runSql(sql, params, 'execute');
  return {
    rows: Array.isArray(rows) ? rows : [],
    insertId: rows.insertId,
    affectedRows: rows.affectedRows,
  };
}

async function transaction(work) {
  if (process.env.DB_MODE === 'memory' || useMemoryFallback) {
    const storeSnapshot = JSON.stringify(memStore);
    const seqSnapshot = JSON.stringify(memSeq);
    const tx = {
      query: async (sql, params = []) => {
        const rows = await executeMemoryQuery(sql, params);
        return {
          rows: Array.isArray(rows) ? rows : [],
          insertId: rows.insertId,
          affectedRows: rows.affectedRows,
        };
      },
    };
    try {
      return await work(tx);
    } catch (err) {
      const restoredStore = JSON.parse(storeSnapshot);
      const restoredSeq = JSON.parse(seqSnapshot);
      for (const k of Object.keys(memStore)) delete memStore[k];
      Object.assign(memStore, restoredStore);
      Object.assign(memSeq, restoredSeq);
      throw err;
    }
  }
  if (isPostgresConfigured()) {
    const client = await getPgPool().connect();
    try {
      await client.query('BEGIN');
      const tx = {
        query: async (sql, params = []) => {
          const { pgSql, pgParams, isSelect } = convertMySqlToPg(sql, params);
          const res = await client.query(pgSql, pgParams);
          if (isSelect || res.command === 'SELECT') {
            return { rows: res.rows, insertId: undefined, affectedRows: res.rowCount ?? 0 };
          }
          return {
            rows: [],
            insertId: res.rows?.[0]?.insert_id,
            affectedRows: res.rowCount ?? 0,
          };
        },
      };
      const result = await work(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
  const connection = await getRealPool().getConnection();
  try {
    await connection.beginTransaction();
    const tx = {
      query: async (sql, params = []) => {
        const [rows] = await connection.execute(sql, params);
        return {
          rows: Array.isArray(rows) ? rows : [],
          insertId: rows.insertId,
          affectedRows: rows.affectedRows,
        };
      },
    };
    const result = await work(tx);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback().catch(() => {});
    throw err;
  } finally {
    connection.release();
  }
}

async function health() {
  if (process.env.DB_MODE === 'memory') {
    return {
      configured: false,
      connected: false,
      persistent: false,
      fallbackActive: true,
      engine: 'In-Memory Fallback (DB_MODE=memory)',
      database: env.dbName,
    };
  }
  if (isPostgresConfigured()) {
    await getPgPool().query('SELECT 1');
    return {
      configured: true,
      connected: true,
      persistent: true,
      engine: 'Cloud SQL (PostgreSQL)',
      database: process.env.SQL_DB_NAME,
    };
  }
  if (!useMemoryFallback) {
    try {
      await getRealPool().query('SELECT 1');
      return {
        configured: true,
        connected: true,
        persistent: true,
        engine: 'MariaDB/MySQL',
        database: env.dbName,
      };
    } catch (err) {
      if (memoryFallbackAllowed() && isConnectivityError(err)) {
        useMemoryFallback = true;
        fallbackReason = `${err.code || err.message} (${env.dbHost}:${env.dbPort})`;
      } else {
        throw err;
      }
    }
  }
  return {
    configured: false,
    connected: false,
    persistent: false,
    fallbackActive: true,
    engine: `In-Memory Fallback (Not persistent — database unreachable: ${fallbackReason})`,
    database: env.dbName,
  };
}

module.exports = { pool, query, transaction, health, isPostgresConfigured };
