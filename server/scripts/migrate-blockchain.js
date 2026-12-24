process.env.DB_ALLOW_MEMORY_FALLBACK = 'false';
const db = require('../src/config/db');
const env = require('../src/config/env');

const mysqlStatements = [
  `CREATE TABLE IF NOT EXISTS blockchain_anchors (
   id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
   entity_type VARCHAR(50) NOT NULL, entity_id VARCHAR(100) NOT NULL,
   document_hash CHAR(66) NOT NULL, chain_id BIGINT UNSIGNED NULL,
   contract_address VARCHAR(42) NULL, transaction_hash VARCHAR(66) NULL,
   block_number BIGINT UNSIGNED NULL, anchored_by BIGINT UNSIGNED NOT NULL,
   status VARCHAR(24) NOT NULL DEFAULT 'confirmed',
   created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, confirmed_at TIMESTAMP NULL DEFAULT NULL,
   UNIQUE KEY uq_blockchain_document_hash (document_hash),
   KEY idx_blockchain_anchor_entity (entity_type, entity_id),
   KEY idx_blockchain_anchor_actor (anchored_by)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS blockchain_workflow_events (
   id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
   event_type VARCHAR(100) NOT NULL, entity_type VARCHAR(50) NOT NULL, entity_id VARCHAR(100) NOT NULL,
   event_hash CHAR(66) NOT NULL, chain_id BIGINT UNSIGNED NULL,
   transaction_hash VARCHAR(66) NULL, block_number BIGINT UNSIGNED NULL,
   actor_user_id BIGINT UNSIGNED NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'confirmed',
   created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
   UNIQUE KEY uq_blockchain_event_hash (event_hash),
   KEY idx_blockchain_workflow_entity (entity_type, entity_id),
   KEY idx_blockchain_workflow_actor (actor_user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS disputes (
   dispute_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
   dispute_code VARCHAR(40) NOT NULL,
   raised_by INT(10) UNSIGNED NOT NULL,
   entity_type VARCHAR(50) NOT NULL DEFAULT 'invoice',
   entity_id VARCHAR(100) NOT NULL,
   category VARCHAR(80) NOT NULL,
   description TEXT NOT NULL,
   status VARCHAR(30) NOT NULL DEFAULT 'open',
   resolution TEXT NULL,
   resolved_by INT(10) UNSIGNED NULL,
   created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
   resolved_at TIMESTAMP NULL DEFAULT NULL,
   UNIQUE KEY uq_dispute_code (dispute_code)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

async function verifyPostgresSchema() {
  const required = ['blockchain_anchors', 'blockchain_workflow_events', 'disputes', 'invoices'];
  for (const tbl of required) {
    const [cols] = await db.pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
      ['public', tbl]
    );
    if (!cols.length) {
      throw new Error(`Missing table "${tbl}" in Cloud SQL PostgreSQL. Push src/db/schema.ts via UpdateSchema first.`);
    }
    if (tbl === 'invoices') {
      const names = new Set(cols.map((c) => c.COLUMN_NAME));
      if (!names.has('storage_key') || !names.has('original_file_name')) {
        throw new Error('invoices table is missing storage_key or original_file_name. Run UpdateSchema.');
      }
    }
  }
}

async function ensureInvoiceColumnsMysql() {
  const [cols] = await db.pool.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'invoices'`,
    [env.dbName]
  );
  const existing = new Set(cols.map((c) => c.COLUMN_NAME));
  if (!existing.has('storage_key')) {
    await db.pool.query(`ALTER TABLE invoices ADD COLUMN storage_key VARCHAR(255) NULL DEFAULT NULL AFTER document_hash`);
  }
  if (!existing.has('original_file_name')) {
    await db.pool.query(`ALTER TABLE invoices ADD COLUMN original_file_name VARCHAR(255) NULL DEFAULT NULL AFTER storage_key`);
  }
}

async function ensureNullableTxColumnsMysql() {
  await db.pool
    .query(
      `ALTER TABLE blockchain_anchors MODIFY COLUMN chain_id BIGINT UNSIGNED NULL, MODIFY COLUMN contract_address VARCHAR(42) NULL, MODIFY COLUMN transaction_hash VARCHAR(66) NULL, MODIFY COLUMN block_number BIGINT UNSIGNED NULL`
    )
    .catch(() => {});
  await db.pool
    .query(
      `ALTER TABLE blockchain_workflow_events MODIFY COLUMN chain_id BIGINT UNSIGNED NULL, MODIFY COLUMN transaction_hash VARCHAR(66) NULL, MODIFY COLUMN block_number BIGINT UNSIGNED NULL`
    )
    .catch(() => {});
}

(async () => {
  try {
    const status = await db.health();
    if (!status.connected || !status.persistent) {
      throw new Error('Persistent database is not connected.');
    }
    if (db.isPostgresConfigured()) {
      await verifyPostgresSchema();
      console.log('Verified Cloud SQL PostgreSQL blockchain and invoice storage tables.');
    } else {
      for (const statement of mysqlStatements) await db.pool.query(statement);
      await ensureInvoiceColumnsMysql();
      await ensureNullableTxColumnsMysql();
      console.log('MariaDB blockchain and invoice storage tables are ready.');
    }
  } catch (error) {
    console.error('Blockchain migration failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.pool.end();
  }
})();
