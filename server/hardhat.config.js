const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
require('@nomicfoundation/hardhat-ethers');
const { AMOY_CHAIN_ID, normalizePrivateKeyForHardhat } = require('./scripts/check-blockchain-env');

const configuredChainId = Number(process.env.POLYGON_AMOY_CHAIN_ID || AMOY_CHAIN_ID);
if (configuredChainId !== AMOY_CHAIN_ID) {
  throw new Error(
    `Refusing Hardhat configuration: POLYGON_AMOY_CHAIN_ID must be ${AMOY_CHAIN_ID} (Polygon Amoy). Received ${configuredChainId}.`
  );
}

const accounts = normalizePrivateKeyForHardhat(process.env.DEPLOYER_PRIVATE_KEY);

module.exports = {
  solidity: '0.8.24',
  paths: { sources: './contracts', tests: './contract-tests', cache: './cache', artifacts: './artifacts' },
  networks: {
    polygonAmoy: {
      url: process.env.POLYGON_AMOY_RPC_URL || 'https://rpc-amoy.polygon.technology',
      chainId: AMOY_CHAIN_ID,
      accounts,
    },
  },
};
