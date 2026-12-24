'use strict';
const path = require('node:path');
const dotenv = require('dotenv');
const { ethers } = require('ethers');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const AMOY_CHAIN_ID = 80002;
const MAINNET_CHAIN_ID = 137;
const DEFAULT_AMOY_RPC = 'https://rpc-amoy.polygon.technology';

function deriveAddressSafe(privateKey) {
  if (!privateKey) return { present: false, valid: false, address: null };
  const trimmed = String(privateKey).trim();
  try {
    const wallet = new ethers.Wallet(trimmed);
    return { present: true, valid: true, address: wallet.address };
  } catch {
    return { present: true, valid: false, address: null };
  }
}

function normalizePrivateKeyForHardhat(privateKey) {
  if (!privateKey) return [];
  const trimmed = String(privateKey).trim();
  const normalized = trimmed.startsWith('0x') ? trimmed : `0x${trimmed}`;
  try {
    new ethers.Wallet(normalized);
    return [normalized];
  } catch {
    throw new Error('DEPLOYER_PRIVATE_KEY is invalid. Configure a valid 32-byte hex EVM private key (never share it).');
  }
}

function validateBlockchainEnv(envMap = process.env, { requireContractAddress = false } = {}) {
  const errors = [];
  const warnings = [];

  const rpcUrlRaw = envMap.POLYGON_AMOY_RPC_URL || '';
  const rpcUrl = rpcUrlRaw || DEFAULT_AMOY_RPC;
  const chainIdRaw = envMap.POLYGON_AMOY_CHAIN_ID || '';
  const chainId = Number(chainIdRaw || AMOY_CHAIN_ID);

  if (!rpcUrlRaw) {
    warnings.push(`POLYGON_AMOY_RPC_URL is not explicitly set; defaulting to ${DEFAULT_AMOY_RPC}.`);
  }
  try {
    const parsed = new URL(rpcUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      errors.push('POLYGON_AMOY_RPC_URL must use http:// or https://.');
    }
  } catch {
    errors.push('POLYGON_AMOY_RPC_URL is not a valid URL.');
  }

  if (chainId === MAINNET_CHAIN_ID) {
    errors.push('Polygon Mainnet (Chain ID 137) is strictly forbidden. Use Polygon Amoy (Chain ID 80002) only.');
  } else if (chainId !== AMOY_CHAIN_ID) {
    errors.push(`POLYGON_AMOY_CHAIN_ID must be ${AMOY_CHAIN_ID} (Polygon Amoy). Received: ${chainIdRaw || chainId}.`);
  }

  const deployer = deriveAddressSafe(envMap.DEPLOYER_PRIVATE_KEY);
  const operatorKey = deriveAddressSafe(envMap.BLOCKCHAIN_PRIVATE_KEY);

  if (!deployer.present) {
    errors.push('DEPLOYER_PRIVATE_KEY is missing.');
  } else if (!deployer.valid) {
    errors.push('DEPLOYER_PRIVATE_KEY is present but is not a valid EVM private key.');
  }

  if (!operatorKey.present) {
    errors.push('BLOCKCHAIN_PRIVATE_KEY is missing.');
  } else if (!operatorKey.valid) {
    errors.push('BLOCKCHAIN_PRIVATE_KEY is present but is not a valid EVM private key.');
  }

  const operatorAddressRaw = envMap.BLOCKCHAIN_OPERATOR_ADDRESS || '';
  const operatorAddressValid = Boolean(operatorAddressRaw && ethers.isAddress(operatorAddressRaw));
  if (!operatorAddressRaw) {
    errors.push('BLOCKCHAIN_OPERATOR_ADDRESS is missing.');
  } else if (!operatorAddressValid) {
    errors.push('BLOCKCHAIN_OPERATOR_ADDRESS is not a valid EVM address.');
  }

  const operatorMatchesKey = Boolean(
    operatorKey.valid &&
      operatorAddressValid &&
      operatorKey.address.toLowerCase() === operatorAddressRaw.toLowerCase()
  );
  if (operatorKey.valid && operatorAddressValid && !operatorMatchesKey) {
    errors.push(
      `Wallet mismatch: BLOCKCHAIN_OPERATOR_ADDRESS (${operatorAddressRaw}) does not match the address derived from BLOCKCHAIN_PRIVATE_KEY (${operatorKey.address}).`
    );
  }

  if (deployer.valid && operatorKey.valid && deployer.address.toLowerCase() === operatorKey.address.toLowerCase()) {
    warnings.push(
      'DEPLOYER_PRIVATE_KEY and BLOCKCHAIN_PRIVATE_KEY resolve to the same address. Using separate wallets for deployer (owner) and runtime operator is recommended.'
    );
  }

  const contractAddressRaw = envMap.AGRISETTLEX_CONTRACT_ADDRESS || '';
  const contractAddressValid = Boolean(contractAddressRaw && ethers.isAddress(contractAddressRaw));
  if (requireContractAddress && !contractAddressRaw) {
    errors.push('AGRISETTLEX_CONTRACT_ADDRESS is missing.');
  } else if (contractAddressRaw && !contractAddressValid) {
    errors.push('AGRISETTLEX_CONTRACT_ADDRESS is set but is not a valid EVM address.');
  }

  return {
    ready: errors.length === 0,
    errors,
    warnings,
    variables: {
      POLYGON_AMOY_RPC_URL: { configured: Boolean(rpcUrlRaw), effective: rpcUrl },
      POLYGON_AMOY_CHAIN_ID: { configured: Boolean(chainIdRaw), effective: chainId, isAmoy: chainId === AMOY_CHAIN_ID },
      DEPLOYER_PRIVATE_KEY: { configured: deployer.present, valid: deployer.valid, address: deployer.address },
      BLOCKCHAIN_PRIVATE_KEY: { configured: operatorKey.present, valid: operatorKey.valid, address: operatorKey.address },
      BLOCKCHAIN_OPERATOR_ADDRESS: {
        configured: Boolean(operatorAddressRaw),
        valid: operatorAddressValid,
        address: operatorAddressValid ? ethers.getAddress(operatorAddressRaw) : null,
        matchesOperatorKey: operatorMatchesKey,
      },
      AGRISETTLEX_CONTRACT_ADDRESS: {
        configured: Boolean(contractAddressRaw),
        valid: contractAddressValid,
        address: contractAddressValid ? ethers.getAddress(contractAddressRaw) : null,
      },
    },
  };
}

async function runCli() {
  const report = validateBlockchainEnv(process.env);
  console.log('=== AgriSettleX Polygon Amoy Pre-Deployment Check ===');
  console.log(JSON.stringify(report, null, 2));

  if (process.argv.includes('--online') && report.variables.POLYGON_AMOY_CHAIN_ID.isAmoy) {
    const provider = new ethers.JsonRpcProvider(report.variables.POLYGON_AMOY_RPC_URL.effective);
    const network = await provider.getNetwork();
    if (Number(network.chainId) !== AMOY_CHAIN_ID) {
      throw new Error(`Connected RPC returned chainId ${network.chainId}, expected Polygon Amoy (${AMOY_CHAIN_ID}).`);
    }
    const block = await provider.getBlockNumber();
    console.log(`RPC reachable: chainId=${network.chainId}, latestBlock=${block}`);
    if (report.variables.DEPLOYER_PRIVATE_KEY.address) {
      const bal = await provider.getBalance(report.variables.DEPLOYER_PRIVATE_KEY.address);
      console.log(`Deployer balance: ${ethers.formatEther(bal)} POL`);
    }
    if (report.variables.BLOCKCHAIN_PRIVATE_KEY.address) {
      const bal = await provider.getBalance(report.variables.BLOCKCHAIN_PRIVATE_KEY.address);
      console.log(`Operator balance: ${ethers.formatEther(bal)} POL`);
    }
  }

  if (!report.ready) {
    process.exitCode = 1;
  }
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error('Preflight check failed:', err.message);
    process.exit(1);
  });
}

module.exports = {
  AMOY_CHAIN_ID,
  MAINNET_CHAIN_ID,
  deriveAddressSafe,
  normalizePrivateKeyForHardhat,
  validateBlockchainEnv,
};
