const path = require('node:path');
const crypto = require('node:crypto');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const runtimeJwtFallback = crypto.randomBytes(32).toString('hex');
const rawJwtSecret = process.env.JWT_SECRET;
const hasConfiguredJwt = Boolean(rawJwtSecret && !rawJwtSecret.includes('replace-with'));

if (!hasConfiguredJwt && process.env.NODE_ENV === 'production') {
  console.warn('[AgriSettleX] JWT_SECRET is not configured in production; using an ephemeral random secret (sessions reset on restart). Set JWT_SECRET in environment variables for persistent sessions.');
}
if (hasConfiguredJwt && process.env.NODE_ENV === 'production' && rawJwtSecret.length < 32) {
  console.warn('[AgriSettleX] JWT_SECRET is shorter than 32 characters in production. Replace it with a strong random secret.');
}

const hasLiveAmoySecrets = Boolean(
  process.env.BLOCKCHAIN_PRIVATE_KEY &&
  process.env.AGRISETTLEX_CONTRACT_ADDRESS
);
const rawMode = String(process.env.BLOCKCHAIN_MODE || (hasLiveAmoySecrets ? 'amoy' : 'local')).trim().toLowerCase();
const blockchainMode = rawMode === 'amoy' ? 'amoy' : 'local';

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  frontendOrigins: (process.env.FRONTEND_ORIGINS || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((x) => x.trim()),
  dbHost: process.env.DB_HOST || '127.0.0.1',
  dbPort: Number(process.env.DB_PORT || 3306),
  dbName: process.env.DB_NAME || 'agrisettlex_db',
  dbUser: process.env.DB_USER || 'root',
  dbPassword: process.env.DB_PASSWORD || '',
  jwtSecret: hasConfiguredJwt ? rawJwtSecret : runtimeJwtFallback,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 10),
  uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || './storage/private'),
  blockchainMode,
  polygonRpcUrl:
    blockchainMode === 'local'
      ? process.env.LOCAL_RPC_URL || 'http://127.0.0.1:8545'
      : process.env.POLYGON_AMOY_RPC_URL || 'https://rpc-amoy.polygon.technology',
  polygonChainId:
    blockchainMode === 'local'
      ? Number(process.env.LOCAL_CHAIN_ID || 31337)
      : Number(process.env.POLYGON_AMOY_CHAIN_ID || 80002),
  blockchainPrivateKey: blockchainMode === 'local' ? '' : process.env.BLOCKCHAIN_PRIVATE_KEY || '',
  contractAddress: blockchainMode === 'local' ? '' : process.env.AGRISETTLEX_CONTRACT_ADDRESS || '',
};
