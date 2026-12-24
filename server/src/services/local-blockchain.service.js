'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { ethers } = require('ethers');

const HARDHAT_CHAIN_ID = 31337;
// Standard public Hardhat development mnemonic (local EVM simulation only — never used on live networks)
const HARDHAT_DEV_MNEMONIC = 'test test test test test test test test test test test junk';

let startPromise = null;
let state = {
  started: false,
  rpcServer: null,
  rpcUrl: null,
  chainId: HARDHAT_CHAIN_ID,
  contractAddress: null,
  deployerAddress: null,
  operatorAddress: null,
  deployTxHash: null,
  authorizeTxHash: null,
  rehydratedAnchors: 0,
  rehydratedEvents: 0,
};

function getLocalDevWallet(index, provider) {
  const derivationPath = `m/44'/60'/0'/0/${index}`;
  const hd = ethers.HDNodeWallet.fromPhrase(HARDHAT_DEV_MNEMONIC, undefined, derivationPath);
  return provider ? hd.connect(provider) : hd;
}

function getLocalBlockchainState() {
  return {
    started: state.started,
    rpcUrl: state.rpcUrl,
    chainId: state.chainId,
    contractAddress: state.contractAddress,
    deployerAddress: state.deployerAddress,
    operatorAddress: state.operatorAddress,
    deployTxHash: state.deployTxHash,
    authorizeTxHash: state.authorizeTxHash,
    rehydratedAnchors: state.rehydratedAnchors,
    rehydratedEvents: state.rehydratedEvents,
  };
}

async function rehydrateFromDatabase(db, contractWithOwner) {
  if (!db || !db.pool) return;
  let anchoredCount = 0;
  let eventCount = 0;

  try {
    const { rows: anchors } = await db.query(
      `SELECT entity_type, entity_id, document_hash
       FROM blockchain_anchors
       WHERE status = 'confirmed'
       ORDER BY id ASC`
    );
    for (const row of anchors) {
      const hash = String(row.document_hash || '').toLowerCase();
      if (!/^0x[0-9a-f]{64}$/.test(hash)) continue;
      try {
        const exists = await contractWithOwner.verifyDocument(hash);
        if (!exists) {
          const tx = await contractWithOwner.anchorDocument(
            hash,
            String(row.entity_type || 'invoice'),
            String(row.entity_id || 'record')
          );
          await tx.wait(1);
          const verifiedAfter = await contractWithOwner.verifyDocument(hash);
          if (verifiedAfter) anchoredCount += 1;
        }
      } catch (err) {
        console.warn('[local-blockchain] Skipped anchor rehydration:', err.message);
      }
    }
  } catch (err) {
    console.warn('[local-blockchain] Anchor rehydration query skipped:', err.message);
  }

  try {
    const { rows: events } = await db.query(
      `SELECT entity_type, entity_id, event_type, event_hash
       FROM blockchain_workflow_events
       WHERE status = 'confirmed'
       ORDER BY id ASC`
    );
    for (const row of events) {
      const hash = String(row.event_hash || '').toLowerCase();
      if (!/^0x[0-9a-f]{64}$/.test(hash)) continue;
      try {
        const exists = await contractWithOwner.verifyWorkflowEvent(hash);
        if (!exists) {
          const tx = await contractWithOwner.recordWorkflowEvent(
            hash,
            String(row.entity_type || 'workflow'),
            String(row.entity_id || 'record'),
            String(row.event_type || 'EVENT')
          );
          await tx.wait(1);
          const verifiedAfter = await contractWithOwner.verifyWorkflowEvent(hash);
          if (verifiedAfter) eventCount += 1;
        }
      } catch (err) {
        console.warn('[local-blockchain] Skipped workflow event rehydration:', err.message);
      }
    }
  } catch (err) {
    console.warn('[local-blockchain] Workflow event rehydration query skipped:', err.message);
  }

  state.rehydratedAnchors = anchoredCount;
  state.rehydratedEvents = eventCount;
}

async function startLocalBlockchain({ db = null } = {}) {
  const serverRoot = path.resolve(__dirname, '../..');
  const configPath = path.join(serverRoot, 'hardhat.config.js');
  if (!process.env.HARDHAT_CONFIG) {
    process.env.HARDHAT_CONFIG = configPath;
  }

  const hre = require('hardhat');
  await hre.network.provider.request({ method: 'hardhat_reset', params: [] });
  const artifactPath = path.join(
    serverRoot,
    'artifacts',
    'contracts',
    'AgriSettleXRegistry.sol',
    'AgriSettleXRegistry.json'
  );
  if (!fs.existsSync(artifactPath)) {
    await hre.run('compile', { quiet: true });
  }
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));

  // Bridge Hardhat's in-process EVM (127.0.0.1 only, Chain ID 31337) to HTTP JSON-RPC
  const rpcServer = http.createServer((req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'POST JSON-RPC required' }));
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(body || '{}');
        const handleOne = async (rpcReq) => {
          try {
            const result = await hre.network.provider.request({
              method: rpcReq.method,
              params: rpcReq.params || [],
            });
            return { jsonrpc: '2.0', id: rpcReq.id ?? null, result };
          } catch (err) {
            return {
              jsonrpc: '2.0',
              id: rpcReq.id ?? null,
              error: { code: err.code || -32000, message: err.message || 'Local EVM error', data: err.data },
            };
          }
        };
        const out = Array.isArray(parsed) ? await Promise.all(parsed.map(handleOne)) : await handleOne(parsed);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(out));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }));
      }
    });
  });

  await new Promise((resolve) => rpcServer.listen(0, '127.0.0.1', resolve));
  const port = rpcServer.address().port;
  const rpcUrl = `http://127.0.0.1:${port}`;

  const network = new ethers.Network('hardhat-local-demo', HARDHAT_CHAIN_ID);
  const provider = new ethers.JsonRpcProvider(rpcUrl, network, {
    staticNetwork: network,
    cacheTimeout: -1,
  });

  const liveNetwork = await provider.getNetwork();
  if (Number(liveNetwork.chainId) !== HARDHAT_CHAIN_ID) {
    await new Promise((resolve) => rpcServer.close(resolve));
    throw new Error(`Local Hardhat EVM must use chain ID ${HARDHAT_CHAIN_ID}, got ${liveNetwork.chainId}.`);
  }

  const deployer = getLocalDevWallet(0, provider);
  const operator = getLocalDevWallet(1, provider);

  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, deployer);
  const contract = await factory.deploy();
  const deployTx = contract.deploymentTransaction();
  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();

  const authTx = await contract.setOperator(operator.address, true);
  await authTx.wait(1);
  const authorized = await contract.operators(operator.address);
  if (!authorized) {
    throw new Error('Failed to authorize local Hardhat operator wallet.');
  }

  const env = require('../config/env');
  env.blockchainMode = 'local';
  env.polygonRpcUrl = rpcUrl;
  env.polygonChainId = HARDHAT_CHAIN_ID;
  env.contractAddress = contractAddress;
  env.blockchainPrivateKey = operator.privateKey;

  state = {
    started: true,
    rpcServer,
    rpcUrl,
    chainId: HARDHAT_CHAIN_ID,
    contractAddress,
    deployerAddress: deployer.address,
    operatorAddress: operator.address,
    deployTxHash: deployTx?.hash || null,
    authorizeTxHash: authTx.hash,
    rehydratedAnchors: 0,
    rehydratedEvents: 0,
  };

  // Rehydrate state via owner/deployer (#0) so operator (#1) keeps a clean live tx history and
  // startup state reconstruction never impersonates historical operator transaction receipts.
  await rehydrateFromDatabase(db, contract);

  console.log(
    `[AgriSettleX] LOCAL BLOCKCHAIN DEMO active on Hardhat EVM (Chain ID ${HARDHAT_CHAIN_ID}) · Contract: ${contractAddress} · Operator: ${operator.address} · Rehydrated: ${state.rehydratedAnchors} anchors, ${state.rehydratedEvents} events`
  );
  return getLocalBlockchainState();
}

async function ensureLocalBlockchainStarted(options = {}) {
  if (state.started) return getLocalBlockchainState();
  if (!startPromise) {
    startPromise = startLocalBlockchain(options).catch((err) => {
      startPromise = null;
      throw err;
    });
  }
  return startPromise;
}

async function stopLocalBlockchain() {
  const srv = state.rpcServer;
  state = {
    started: false,
    rpcServer: null,
    rpcUrl: null,
    chainId: HARDHAT_CHAIN_ID,
    contractAddress: null,
    deployerAddress: null,
    operatorAddress: null,
    deployTxHash: null,
    authorizeTxHash: null,
    rehydratedAnchors: 0,
    rehydratedEvents: 0,
  };
  startPromise = null;
  if (srv) {
    await new Promise((resolve) => srv.close(resolve));
  }
}

module.exports = {
  HARDHAT_CHAIN_ID,
  ensureLocalBlockchainStarted,
  stopLocalBlockchain,
  getLocalBlockchainState,
};
