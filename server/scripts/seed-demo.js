process.env.DB_ALLOW_MEMORY_FALLBACK = 'false';
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');

(async () => {
  const status = await db.health();
  if (!status.connected || !status.persistent) {
    throw new Error('Cannot seed: no persistent database is connected.');
  }

  const hash = await bcrypt.hash(process.env.DEMO_PASSWORD || 'Demo@12345', 12);

  if (db.isPostgresConfigured()) {
    const users = [
      [5, 'Harpreet Singh', 'farmer@agrisettlex.demo', 'farmer', '9000000001', 'Hapur, Uttar Pradesh'],
      [6, 'Ananya Deshmukh', 'buyer@agrisettlex.demo', 'buyer', '9000000002', 'Meerut, Uttar Pradesh'],
      [7, 'Vikram Rathore', 'transporter@agrisettlex.demo', 'transporter', '9000000003', 'Ghaziabad, Uttar Pradesh'],
      [8, 'Siddharth Verma', 'admin@agrisettlex.demo', 'admin', '9000000004', 'Demo Office'],
      [9, 'Meera Nair', 'warehouse@agrisettlex.demo', 'warehouse', '9000000014', 'AgriSettleX Demo'],
      [10, 'Rohan Kulkarni', 'financier@agrisettlex.demo', 'financier', '9000000015', 'AgriSettleX Demo'],
      [11, 'Kavita Menon', 'insurer@agrisettlex.demo', 'insurer', '9000000016', 'AgriSettleX Demo'],
    ];

    for (const [id, name, email, role, phone, address] of users) {
      await db.pool.query(
        `INSERT INTO users(user_id, name, email, password_hash, role, phone, address)
         VALUES($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (email) DO UPDATE SET
           name = EXCLUDED.name,
           role = EXCLUDED.role,
           password_hash = EXCLUDED.password_hash,
           phone = EXCLUDED.phone,
           address = EXCLUDED.address`,
        [id, name, email, hash, role, phone, address]
      );
    }

    await db.pool.query(
      `INSERT INTO crop_listings(listing_id, farmer_id, crop_name, quantity, expected_price, location, status)
       VALUES(1, 5, 'Wheat', 50.00, 2500.00, 'Hapur, Uttar Pradesh', 'sold')
       ON CONFLICT (listing_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO agreements(agreement_id, listing_id, farmer_id, buyer_id, agreed_quantity, agreed_price, delivery_date, status, document_hash)
       VALUES(1, 1, 5, 6, 50.00, 2500.00, '2026-12-05', 'active', NULL)
       ON CONFLICT (agreement_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO shipments(shipment_id, agreement_id, transporter_id, tracking_reference, dispatch_date, status)
       VALUES(1, 1, 7, 'AGX-DEMO-001', '2026-11-27T21:42:51Z', 'delivered')
       ON CONFLICT (shipment_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO delivery_confirmations(confirmation_id, shipment_id, confirmed_by, received_quantity, quality_status, remarks)
       VALUES(1, 1, 6, 50.00, 'accepted', 'Demo delivery accepted in full')
       ON CONFLICT (confirmation_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO invoices(invoice_id, agreement_id, issuer_id, invoice_number, amount, due_date, document_hash, storage_key, original_file_name, status)
       VALUES(1, 1, 5, 'INV-AGX-001', 125000.00, '2026-12-15', NULL, NULL, NULL, 'pending')
       ON CONFLICT (invoice_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO invoice_checks(check_id, invoice_id, matched_invoice_id, check_result)
       VALUES(1, 1, NULL, 'unique')
       ON CONFLICT (check_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO financial_obligations(obligation_id, invoice_id, debtor_id, creditor_id, amount, due_date, status)
       VALUES(1, 1, 6, 5, 125000.00, '2026-12-15', 'pending')
       ON CONFLICT (obligation_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO settlement_batches(batch_id, created_by, total_amount, status)
       VALUES(1, 8, 125000.00, 'proposed')
       ON CONFLICT (batch_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO settlement_batch_items(item_id, batch_id, obligation_id, included_amount)
       VALUES(1, 1, 1, 125000.00)
       ON CONFLICT (item_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO settlement_transfers(transfer_id, batch_id, payer_id, payee_id, amount, status)
       VALUES(1, 1, 6, 5, 125000.00, 'proposed')
       ON CONFLICT (transfer_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO passport_credentials(credential_id, farmer_id, credential_type, source_type, source_id, verification_status, issued_at)
       VALUES(1, 5, 'Verified Crop Sale', 'invoice', 1, 'verified', '2026-11-27T21:42:51Z')
       ON CONFLICT (credential_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO weather_records(weather_id, location, temperature, rainfall, humidity, weather_condition, source, recorded_at)
       VALUES(1, 'Hapur, Uttar Pradesh', 27.50, 2.00, 65.00, 'Partly cloudy', 'DEMO_DATA', '2026-11-27T21:42:51Z')
       ON CONFLICT (weather_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO weather_alerts(alert_id, weather_id, user_id, listing_id, alert_type, severity, risk_score, estimated_impact, message, recommended_action)
       VALUES(1, 1, 5, 1, 'Weather monitoring', 'medium', 35.00, 5000.00, 'Demonstration weather alert for wheat listing', 'Monitor local weather updates')
       ON CONFLICT (alert_id) DO NOTHING`
    );

    await db.pool.query(
      `INSERT INTO blockchain_events(event_id, initiated_by, entity_type, entity_id, event_type, transaction_hash, network_name, event_status)
       VALUES(1, 8, 'invoice', 1, 'INVOICE_CREATED', NULL, 'DEMO_NETWORK', 'pending')
       ON CONFLICT (event_id) DO NOTHING`
    );

    const sequenceSync = [
      ['users', 'user_id'],
      ['crop_listings', 'listing_id'],
      ['agreements', 'agreement_id'],
      ['shipments', 'shipment_id'],
      ['delivery_confirmations', 'confirmation_id'],
      ['invoices', 'invoice_id'],
      ['invoice_checks', 'check_id'],
      ['financial_obligations', 'obligation_id'],
      ['settlement_batches', 'batch_id'],
      ['settlement_batch_items', 'item_id'],
      ['settlement_transfers', 'transfer_id'],
      ['passport_credentials', 'credential_id'],
      ['weather_records', 'weather_id'],
      ['weather_alerts', 'alert_id'],
      ['blockchain_events', 'event_id'],
      ['blockchain_anchors', 'id'],
      ['blockchain_workflow_events', 'id'],
      ['disputes', 'dispute_id'],
    ];

    for (const [table, col] of sequenceSync) {
      await db.pool.query(
        `SELECT setval(pg_get_serial_sequence($1, $2), COALESCE((SELECT MAX(${col}) FROM ${table}), 1), true)`,
        [table, col]
      );
    }

    console.log(`Seeded Cloud SQL PostgreSQL (${status.database}) with 7 demo accounts and baseline trade records.`);
    return;
  }

  const linked = [
    [5, 'Harpreet Singh', 'farmer@agrisettlex.demo', 'farmer'],
    [6, 'Ananya Deshmukh', 'buyer@agrisettlex.demo', 'buyer'],
    [7, 'Vikram Rathore', 'transporter@agrisettlex.demo', 'transporter'],
    [8, 'Siddharth Verma', 'admin@agrisettlex.demo', 'admin'],
  ];
  for (const [id, name, email, role] of linked) {
    await db.query('UPDATE users SET name=?,email=?,role=?,password_hash=? WHERE user_id=?', [name, email, role, hash, id]);
  }
  const extra = [
    ['Meera Nair', 'warehouse@agrisettlex.demo', 'warehouse', '9000000014'],
    ['Rohan Kulkarni', 'financier@agrisettlex.demo', 'financier', '9000000015'],
    ['Kavita Menon', 'insurer@agrisettlex.demo', 'insurer', '9000000016'],
  ];
  for (const [name, email, role, phone] of extra) {
    await db.query(
      'INSERT INTO users(name,email,password_hash,role,phone,address) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role=VALUES(role),name=VALUES(name)',
      [name, email, hash, role, phone, 'AgriSettleX Demo']
    );
  }
  await db.query("UPDATE users SET password_hash=? WHERE password_hash='DEMO_HASH_REPLACE_BEFORE_LOGIN'", [hash]);
  console.log(`Seeded ${status.engine} (${status.database}) with 7 demo-role accounts.`);
})()
  .catch((e) => {
    console.error('Seed failed:', e.message);
    process.exitCode = 1;
  })
  .finally(() => db.pool.end());
