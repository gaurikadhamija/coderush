process.env.DB_ALLOW_MEMORY_FALLBACK = 'false';
const db = require('../src/config/db');

(async () => {
  try {
    const status = await db.health();
    console.log(status);
    if (!status.connected || !status.persistent) {
      throw new Error('No persistent database is connected.');
    }
    const [rows] = await db.pool.query('SHOW TABLES');
    console.log('Tables:', rows.length);
    if (!rows.length) {
      throw new Error('No tables found. Apply the schema first (Cloud SQL Drizzle UpdateSchema or import sql/agrisettlex_db.sql).');
    }
  } finally {
    await db.pool.end();
  }
})().catch((e) => {
  console.error('Database check failed:', e.message);
  process.exit(1);
});
