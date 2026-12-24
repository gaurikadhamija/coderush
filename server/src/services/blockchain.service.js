'use strict';
const { ethers } = require('ethers');
const env = require('../config/env');
const HttpError = require('../utils/http-error');
const { getLocalBlockchainState } = require('./local-blockchain.service');

const ABI = [
  'function owner() external view returns (address)',
  'function operators(address account) external view returns (bool)',
  'function recordCount() external view returns (uint256)',
  'function anchorDocument(bytes32 documentHash, string entityType, string entityId) external returns (uint256)',
  'function verifyDocument(bytes32 documentHash) external view returns (bool)',
  'function recordWorkflowEvent(bytes32 eventHash, string entityType, string entityId, string eventType) external',
  'function verifyWorkflowEvent(bytes32 eventHash) external view returns (bool)',
  'event OperatorUpdated(address indexed operator, bool enabled)',
  'event DocumentAnchored(uint256 indexed recordId, bytes32 indexed documentHash, string entityType, string entityId, address indexed actor)',
  'event WorkflowEventRecorded(bytes32 indexed eventHash, string entityType, string entityId, string eventType, address indexed actor)',
];

const EXPLORER_BASE = 'https://amoy.polygonscan.com';

function isLocalDemo() {
  return env.blockchainMode === 'local' || Number(env.polygonChainId) === 31337;
}

function getNetworkLabel() {
  return isLocalDemo() ? 'Hardhat Local EVM' : 'Polygon Amoy';
}

function getConfirmations() {
  const defaultConfs = isLocalDemo() ? 1 : 2;
  return Math.max(1, Number(process.env.BLOCKCHAIN_CONFIRMATIONS || defaultConfs));
}

function explorerTxUrl(txHash, chainIdOverride = null) {
  if (!txHash) return null;
  if (isLocalDemo() || Number(chainIdOverride) === 31337) return null;
  return `${EXPLORER_BASE}/tx/${txHash}`;
}

function explorerAddressUrl(address, chainIdOverride = null) {
  if (!address) return null;
  if (isLocalDemo() || Number(chainIdOverride) === 31337) return null;
  return `${EXPLORER_BASE}/address/${address}`;
}

function getOperatorAddressSafe() {
  if (!env.blockchainPrivateKey) return null;
  try {
    return new ethers.Wallet(env.blockchainPrivateKey).address;
  } catch {
    return null;
  }
}

function isValidAddress(addr) {
  return Boolean(addr && ethers.isAddress(addr));
}

function createProvider() {
  const chainId = Number(env.polygonChainId);
  if (chainId === 137) {
    throw new HttpError(503, 'Polygon Mainnet (chain ID 137) is disabled.');
  }
  if (env.blockchainMode === 'local' && chainId !== 31337) {
    throw new HttpError(
      503,
      `LOCAL BLOCKCHAIN DEMO requires Hardhat chain ID 31337 (refusing chain ID ${chainId}).`
    );
  }
  if (!env.polygonRpcUrl) {
    throw new HttpError(503, `${getNetworkLabel()} RPC URL is not configured.`);
  }
  try {
    const netName = isLocalDemo() ? 'hardhat-local-demo' : 'polygon-amoy';
    const network = new ethers.Network(netName, chainId);
    return new ethers.JsonRpcProvider(env.polygonRpcUrl, network, {
      staticNetwork: network,
      cacheTimeout: -1,
    });
  } catch {
    throw new HttpError(503, `Unable to initialize the ${getNetworkLabel()} RPC provider.`);
  }
}

function getProvider() {
  if (!isValidAddress(env.contractAddress)) {
    throw new HttpError(
      503,
      'Blockchain verification is not configured. Deploy AgriSettleXRegistry and set a valid AGRISETTLEX_CONTRACT_ADDRESS.'
    );
  }
  return createProvider();
}

async function assertContractDeployed(provider) {
  try {
    const [rawChainId, code] = await Promise.race([
      Promise.all([provider.send('eth_chainId', []), provider.getCode(env.contractAddress)]),
      new Promise((_, reject) => setTimeout(() => reject(new Error('RPC_TIMEOUT')), 8000)),
    ]);
    const rpcChainId = Number(rawChainId);
    if (rpcChainId === 137 || rpcChainId !== Number(env.polygonChainId)) {
      throw new HttpError(
        503,
        `RPC network mismatch: node reports chain ID ${rpcChainId}, expected ${env.polygonChainId} (${getNetworkLabel()}).`
      );
    }
    if (env.blockchainMode === 'local' && rpcChainId !== 31337) {
      throw new HttpError(
        503,
        `LOCAL BLOCKCHAIN DEMO cannot connect to chain ID ${rpcChainId}. Expected Hardhat local chain ID 31337.`
      );
    }
    if (!code || code === '0x') {
      throw new HttpError(
        503,
        `No contract bytecode found at ${env.contractAddress} on ${getNetworkLabel()} (chain ${env.polygonChainId}).`
      );
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw mapBlockchainError(err);
  }
}

function getReadContract(providerOverride) {
  const provider = providerOverride || getProvider();
  return new ethers.Contract(env.contractAddress, ABI, provider);
}

function getWriteContract() {
  if (!env.blockchainPrivateKey) {
    throw new HttpError(
      503,
      'Blockchain writes are not configured. Operator signing key is unavailable.'
    );
  }
  const provider = getProvider();
  let wallet;
  try {
    wallet = new ethers.Wallet(env.blockchainPrivateKey, provider);
  } catch {
    throw new HttpError(503, 'Operator private key is invalid for the active EVM network.');
  }
  return {
    provider,
    wallet,
    contract: new ethers.Contract(env.contractAddress, ABI, wallet),
  };
}

function mapBlockchainError(err) {
  if (err instanceof HttpError) return err;
  const msg = String(err?.reason || err?.shortMessage || err?.message || '');
  const lower = msg.toLowerCase();

  if (lower.includes('hash already anchored')) {
    return new HttpError(409, 'This document fingerprint is already anchored on-chain.');
  }
  if (lower.includes('event already recorded')) {
    return new HttpError(409, 'This workflow event fingerprint is already recorded on-chain.');
  }
  if (lower.includes('not an authorised operator') || lower.includes('not an authorized operator')) {
    return new HttpError(
      403,
      'Backend operator wallet is not authorized on AgriSettleXRegistry.'
    );
  }
  if (lower.includes('empty document hash') || lower.includes('empty event hash') || lower.includes('missing entity')) {
    return new HttpError(400, msg);
  }
  if (err?.code === 'INSUFFICIENT_FUNDS' || lower.includes('insufficient funds')) {
    return new HttpError(502, `Insufficient test balance in the ${getNetworkLabel()} operator wallet for gas.`);
  }
  if (
    err?.code === 'NETWORK_ERROR' ||
    err?.code === 'TIMEOUT' ||
    err?.code === 'SERVER_ERROR' ||
    msg === 'RPC_TIMEOUT' ||
    lower.includes('failed to fetch') ||
    lower.includes('could not detect network') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound')
  ) {
    return new HttpError(503, `${getNetworkLabel()} RPC endpoint is unreachable or timed out.`);
  }
  if (err?.code === 'CALL_EXCEPTION') {
    return new HttpError(502, `Smart contract call reverted: ${err.reason || err.shortMessage || 'execution reverted'}`);
  }
  return new HttpError(502, msg || 'Blockchain transaction failed.');
}

async function waitForConfirmation(tx) {
  try {
    const confirmations = getConfirmations();
    const receipt = await tx.wait(confirmations);
    if (!receipt || receipt.status !== 1) {
      const revertErr = new HttpError(502, 'The blockchain transaction reverted or was not confirmed successfully.');
      revertErr.transactionHash = receipt?.hash || tx.hash || null;
      throw revertErr;
    }
    const txHash = receipt.hash || tx.hash;
    return {
      transactionHash: txHash,
      blockNumber: Number(receipt.blockNumber),
      blockHash: receipt.blockHash || null,
      from: receipt.from || null,
      to: receipt.to || env.contractAddress,
      gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : null,
      receiptStatus: receipt.status,
      contractAddress: env.contractAddress,
      chainId: env.polygonChainId,
      network: getNetworkLabel(),
      isLocalDemo: isLocalDemo(),
      confirmations,
      explorerUrl: explorerTxUrl(txHash),
    };
  } catch (err) {
    const mapped = mapBlockchainError(err);
    if (tx?.hash && !mapped.transactionHash) {
      mapped.transactionHash = tx.hash;
    }
    throw mapped;
  }
}

async function getTransactionReceipt(txHash) {
  if (!/^0x[a-fA-F0-9]{64}$/.test(String(txHash || '').trim())) {
    throw new HttpError(400, 'A valid 32-byte transaction hash (0x + 64 hex chars) is required.');
  }
  const cleanHash = String(txHash).trim();
  const provider = getProvider();
  await assertContractDeployed(provider);
  try {
    const [receipt, tx] = await Promise.all([
      provider.getTransactionReceipt(cleanHash),
      provider.getTransaction(cleanHash),
    ]);
    if (!receipt) {
      throw new HttpError(
        404,
        isLocalDemo()
          ? 'Transaction receipt not found in the active local Hardhat EVM session (it may belong to an earlier pre-restart EVM state).'
          : 'Transaction receipt not found on the configured EVM network.'
      );
    }
    return {
      transactionHash: receipt.hash,
      blockNumber: Number(receipt.blockNumber),
      blockHash: receipt.blockHash,
      from: receipt.from,
      to: receipt.to,
      contractAddress: receipt.contractAddress || env.contractAddress,
      gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : null,
      effectiveGasPrice: receipt.gasPrice ? receipt.gasPrice.toString() : null,
      status: receipt.status,
      statusLabel: receipt.status === 1 ? 'Confirmed (Success)' : 'Reverted',
      logsCount: Array.isArray(receipt.logs) ? receipt.logs.length : 0,
      nonce: tx ? Number(tx.nonce) : null,
      chainId: env.polygonChainId,
      network: getNetworkLabel(),
      isLocalDemo: isLocalDemo(),
      explorerUrl: explorerTxUrl(receipt.hash),
    };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw mapBlockchainError(err);
  }
}

async function hasTransactionReceipt(txHash) {
  if (!/^0x[a-fA-F0-9]{64}$/.test(String(txHash || '').trim())) return false;
  try {
    const provider = getProvider();
    const receipt = await provider.getTransactionReceipt(String(txHash).trim());
    return Boolean(receipt && receipt.status === 1);
  } catch {
    return false;
  }
}

async function getBlockchainStatus() {
  const localMode = isLocalDemo();
  const localMeta = localMode ? getLocalBlockchainState() : null;
  const hasContractAddress = isValidAddress(env.contractAddress);
  const operatorAddress = getOperatorAddressSafe();
  const hasOperatorWallet = Boolean(operatorAddress);
  const configured = Boolean(hasContractAddress && hasOperatorWallet);

  const base = {
    mode: localMode ? 'local' : 'amoy',
    isLocalDemo: localMode,
    demoBadge: localMode ? 'LOCAL BLOCKCHAIN DEMO' : null,
    network: getNetworkLabel(),
    chainId: env.polygonChainId,
    contractAddress: env.contractAddress || null,
    contractAddressValid: hasContractAddress,
    deployerAddress: localMeta?.deployerAddress || null,
    operatorAddress,
    hasOperatorWallet,
    configured,
    contractDeployed: false,
    rpcConnected: false,
    operatorAuthorized: null,
    latestBlock: null,
    onChainRecordCount: null,
    deployTxHash: localMeta?.deployTxHash || null,
    authorizeTxHash: localMeta?.authorizeTxHash || null,
    explorer: localMode ? null : EXPLORER_BASE,
    contractExplorerUrl: hasContractAddress ? explorerAddressUrl(env.contractAddress) : null,
    persistenceSummary: localMode
      ? 'Application records persist in Cloud SQL (PostgreSQL); smart contract transactions execute on the local Hardhat EVM (Chain ID 31337).'
      : 'Application records persist in Cloud SQL (PostgreSQL); smart contract transactions target Polygon Amoy (Chain ID 80002).',
    statusMessage: '',
    connectionError: null,
  };

  if (!hasContractAddress) {
    base.statusMessage = !env.contractAddress
      ? 'Contract not configured. Deploy AgriSettleXRegistry and set AGRISETTLEX_CONTRACT_ADDRESS.'
      : 'AGRISETTLEX_CONTRACT_ADDRESS is not a valid EVM address.';
    return base;
  }

  try {
    const provider = createProvider();
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('RPC_TIMEOUT')), 5000));
    const [rawChainId, blockNumber, code] = await Promise.race([
      Promise.all([provider.send('eth_chainId', []), provider.getBlockNumber(), provider.getCode(env.contractAddress)]),
      timeout,
    ]);
    const rpcChainId = Number(rawChainId);
    if (rpcChainId === 137 || rpcChainId !== Number(env.polygonChainId)) {
      throw new HttpError(
        503,
        `RPC network mismatch: node reports chain ID ${rpcChainId}, expected ${env.polygonChainId} (${getNetworkLabel()}).`
      );
    }

    base.rpcConnected = true;
    base.latestBlock = Number(blockNumber);
    base.contractDeployed = Boolean(code && code !== '0x');

    if (!base.contractDeployed) {
      base.statusMessage = `Connected to ${getNetworkLabel()} (block #${blockNumber}), but no contract bytecode exists at ${env.contractAddress}.`;
      return base;
    }

    const contract = getReadContract(provider);
    const readJobs = [contract.recordCount()];
    if (operatorAddress) {
      readJobs.push(contract.owner(), contract.operators(operatorAddress));
    }
    const [count, ownerAddr, isOp] = await Promise.race([Promise.all(readJobs), timeout]);
    base.onChainRecordCount = Number(count);

    if (operatorAddress) {
      base.operatorAuthorized = Boolean(
        isOp || (ownerAddr && ownerAddr.toLowerCase() === operatorAddress.toLowerCase())
      );
      if (!base.operatorAuthorized) {
        base.statusMessage =
          'Contract deployed, but the backend operator wallet is not authorized.';
      } else if (localMode) {
        base.statusMessage =
          'LOCAL BLOCKCHAIN DEMO · Hardhat Local EVM (Chain ID 31337) connected · Local contract deployed & dummy operator authorized.';
      } else {
        base.statusMessage = 'Connected to Polygon Amoy · Contract deployed and backend operator authorized.';
      }
    } else {
      base.statusMessage =
        'Contract deployed (read-only verification active). Configure operator signing key to enable writes.';
    }
    return base;
  } catch (err) {
    const mapped = mapBlockchainError(err);
    base.connectionError = mapped.message;
    base.statusMessage = mapped.message;
    return base;
  }
}

async function anchorDocument(hash, entityType, entityId) {
  const { provider, wallet, contract } = getWriteContract();
  await assertContractDeployed(provider);
  try {
    const [ownerAddr, isOp, alreadyExists] = await Promise.all([
      contract.owner(),
      contract.operators(wallet.address),
      contract.verifyDocument(hash),
    ]);
    if (!isOp && ownerAddr.toLowerCase() !== wallet.address.toLowerCase()) {
      throw new HttpError(
        403,
        `Operator wallet ${wallet.address} is not authorized on AgriSettleXRegistry.`
      );
    }
    if (alreadyExists) {
      throw new HttpError(409, 'This document fingerprint is already anchored on-chain.');
    }
    const tx = await contract.anchorDocument(hash, entityType, entityId);
    return await waitForConfirmation(tx);
  } catch (err) {
    throw mapBlockchainError(err);
  }
}

async function verifyDocument(hash) {
  const provider = getProvider();
  await assertContractDeployed(provider);
  try {
    const contract = getReadContract(provider);
    return Boolean(await contract.verifyDocument(hash));
  } catch (err) {
    throw mapBlockchainError(err);
  }
}

async function recordWorkflowEvent(eventHash, entityType, entityId, eventType) {
  const { provider, wallet, contract } = getWriteContract();
  await assertContractDeployed(provider);
  try {
    const [ownerAddr, isOp, alreadyExists] = await Promise.all([
      contract.owner(),
      contract.operators(wallet.address),
      contract.verifyWorkflowEvent(eventHash),
    ]);
    if (!isOp && ownerAddr.toLowerCase() !== wallet.address.toLowerCase()) {
      throw new HttpError(
        403,
        `Operator wallet ${wallet.address} is not authorized on AgriSettleXRegistry.`
      );
    }
    if (alreadyExists) {
      throw new HttpError(409, 'This workflow event fingerprint is already recorded on-chain.');
    }
    const tx = await contract.recordWorkflowEvent(eventHash, entityType, entityId, eventType);
    return await waitForConfirmation(tx);
  } catch (err) {
    throw mapBlockchainError(err);
  }
}

async function verifyWorkflowEvent(eventHash) {
  const provider = getProvider();
  await assertContractDeployed(provider);
  try {
    const contract = getReadContract(provider);
    return Boolean(await contract.verifyWorkflowEvent(eventHash));
  } catch (err) {
    throw mapBlockchainError(err);
  }
}

module.exports = {
  ABI,
  EXPLORER_BASE,
  isLocalDemo,
  getNetworkLabel,
  explorerTxUrl,
  explorerAddressUrl,
  getBlockchainStatus,
  getTransactionReceipt,
  hasTransactionReceipt,
  anchorDocument,
  verifyDocument,
  recordWorkflowEvent,
  verifyWorkflowEvent,
  mapBlockchainError,
};
