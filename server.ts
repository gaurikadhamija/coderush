import express from 'express';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const env = require('./server/src/config/env.js');
const db = require('./server/src/config/db.js');
const { ensureLocalBlockchainStarted, stopLocalBlockchain } = require('./server/src/services/local-blockchain.service.js');
const apiApp = require('./server/src/app.js');

async function startServer() {
  if (env.blockchainMode === 'local') {
    try {
      await ensureLocalBlockchainStarted({ db });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[AgriSettleX] Local Hardhat EVM skipped (continuing with offline/browser ledger):', msg);
    }
  }

  const app = express();
  const port = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.use(apiApp);

  if (process.env.NODE_ENV !== 'production') {
    const fs = await import('node:fs');
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    const sourceHtmlPath = path.resolve(__dirname, 'index.source.html');
    app.get(['/', '/index.html'], async (req, res, next) => {
      try {
        if (!fs.existsSync(sourceHtmlPath)) return next();
        const raw = fs.readFileSync(sourceHtmlPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, raw);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`AgriSettleX server listening on http://0.0.0.0:${port}`);
  });

  const shutdown = async () => {
    await stopLocalBlockchain().catch(() => {});
    server.close(() => process.exit(0));
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start AgriSettleX server:', err);
  process.exit(1);
});
