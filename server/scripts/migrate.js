process.env.DB_ALLOW_MEMORY_FALLBACK = 'false';
const db = require('../src/config/db');

(async () => {
  try {
    const status = await db.health();
    if (!status.connected || !status.persistent) {
      throw new Error('No persistent database is connected.');
    }
    if (db.isPostgresConfigured()) {
      const [rows] = await db.pool.query('SHOW TABLES');
      console.log(`Cloud SQL PostgreSQL (${status.database}) connected. Active tables: ${rows.length}. Schema is managed via src/db/schema.ts and Drizzle UpdateSchema.`);
      if (!rows.length) {
        console.log('No tables found yet. Apply src/db/schema.ts via Cloud SQL UpdateSchema.');
        process.exitCode = 1;
      }
    } else {
      console.log('MariaDB/MySQL connected. Import sql/agrisettlex_db.sql using phpMyAdmin or mysql CLI if tables are not yet created, then run npm run db:blockchain-migrate.');
    }
  } finally {
    await db.pool.end();
  }
})().catch((e) => {
  console.error('Migration check failed:', e.message);
  process.exit(1);
});
