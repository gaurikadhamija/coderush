const app = require('./app');
const env = require('./config/env');
const db = require('./config/db');
const { ensureLocalBlockchainStarted, stopLocalBlockchain } = require('./services/local-blockchain.service');

async function boot() {
  if (env.blockchainMode === 'local') {
    await ensureLocalBlockchainStarted({ db });
  }
  const server = app.listen(env.port, () => console.log(`AgriSettleX API listening on http://localhost:${env.port}`));
  async function shutdown(signal) {
    console.log(`${signal} received; closing API server...`);
    await stopLocalBlockchain().catch(() => {});
    server.close(async () => {
      try {
        await db.pool.end();
      } finally {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(1), 10000).unref();
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

boot().catch((err) => {
  console.error('Failed to start AgriSettleX API:', err);
  process.exit(1);
});
