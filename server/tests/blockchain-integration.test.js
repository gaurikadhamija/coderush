'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { ethers } = require('ethers');

const { hashWorkflowEvent } = require('../src/services/hash.service');

test('hashWorkflowEvent canonicalizes nested key ordering deterministically', () => {
  const h1 = hashWorkflowEvent({
    entityType: 'invoice',
    entityId: 'INV-1',
    eventType: 'INVOICE_ACCEPTED',
    actor: '6',
    details: { b: 2, a: { y: true, x: 'ok' } },
  });
  const h2 = hashWorkflowEvent({
    entityType: 'invoice',
    entityId: 'INV-1',
    eventType: 'INVOICE_ACCEPTED',
    actor: '6',
    details: { a: { x: 'ok', y: true }, b: 2 },
  });
  assert.equal(h1, h2);
  assert.match(h1, /^0x[0-9a-f]{64}$/);
});

test('AgriSettleXRegistry smart contract + Express REST APIs work end-to-end on local EVM', async (t) => {
  process.env.DB_MODE = 'memory';
  process.env.BLOCKCHAIN_CONFIRMATIONS = '1';

  const hre = require('hardhat');
  await hre.run('compile', { quiet: true });

  // Bridge Hardhat's in-process EIP-1193 provider to localhost HTTP JSON-RPC
  const rpcServer = http.createServer(async (req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', async () => {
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
            error: { code: err.code || -32000, message: err.message || 'EVM error', data: err.data },
          };
        }
      };
      const out = Array.isArray(parsed) ? await Promise.all(parsed.map(handleOne)) : await handleOne(parsed);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out));
    });
  });

  await new Promise((resolve) => rpcServer.listen(0, '127.0.0.1', resolve));
  const rpcPort = rpcServer.address().port;
  const rpcUrl = `http://127.0.0.1:${rpcPort}`;

  // Use deterministic Hardhat local accounts (only for in-memory test EVM)
  const deployerKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
  const operatorKey = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';
  const strangerKey = '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a';

  const network = new ethers.Network('hardhat-local', 31337);
  const provider = new ethers.JsonRpcProvider(rpcUrl, network, {
    staticNetwork: network,
    cacheTimeout: -1,
  });
  const deployer = new ethers.Wallet(deployerKey, provider);
  const operator = new ethers.Wallet(operatorKey, provider);
  const stranger = new ethers.Wallet(strangerKey, provider);

  const artifact = require('../artifacts/contracts/AgriSettleXRegistry.sol/AgriSettleXRegistry.json');
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, deployer);
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  const contractAddress = await contract.getAddress();

  // Configure env before mounting app routes/services
  const env = require('../src/config/env');
  const prevEnv = { ...env };
  env.polygonRpcUrl = rpcUrl;
  env.polygonChainId = 31337;
  env.contractAddress = contractAddress;
  env.blockchainPrivateKey = operatorKey;

  const app = require('../src/app');
  const apiServer = http.createServer(app);
  await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
  const apiPort = apiServer.address().port;
  const apiBase = `http://127.0.0.1:${apiPort}/api/v1`;

  const uploadedFilesSnapshot = new Set(fs.existsSync(env.uploadDir) ? fs.readdirSync(env.uploadDir) : []);

  t.after(async () => {
    Object.assign(env, prevEnv);
    if (fs.existsSync(env.uploadDir)) {
      for (const f of fs.readdirSync(env.uploadDir)) {
        if (!uploadedFilesSnapshot.has(f)) {
          fs.unlinkSync(path.join(env.uploadDir, f));
        }
      }
    }
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => rpcServer.close(resolve));
  });

  // 1. Unauthorized operator check on smart contract & REST API
  const unauthorizedContract = contract.connect(stranger);
  await assert.rejects(
    () => unauthorizedContract.anchorDocument(ethers.keccak256(ethers.toUtf8Bytes('test')), 'invoice', 'INV-0'),
    /Not an authorised operator/
  );

  // Authorize backend operator on contract
  const authTx = await contract.setOperator(operator.address, true);
  await authTx.wait();
  assert.equal(await contract.operators(operator.address), true);

  // Login as farmer, buyer, transporter, admin
  const loginAs = async (email) => {
    const r = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: process.env.DEMO_PASSWORD || 'Demo@12345' }),
    });
    assert.equal(r.status, 200);
    const json = await r.json();
    return json.token;
  };

  const farmerToken = await loginAs('farmer@agrisettlex.demo');
  const buyerToken = await loginAs('buyer@agrisettlex.demo');
  const transporterToken = await loginAs('transporter@agrisettlex.demo');
  const adminToken = await loginAs('admin@agrisettlex.demo');

  // 2. GET /blockchain/status
  const statusRes = await fetch(`${apiBase}/blockchain/status`, {
    headers: { Authorization: `Bearer ${farmerToken}` },
  });
  assert.equal(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.equal(statusData.rpcConnected, true);
  assert.equal(statusData.contractDeployed, true);
  assert.equal(statusData.operatorAuthorized, true);
  assert.equal(statusData.contractAddress, contractAddress);
  assert.equal(JSON.stringify(statusData).includes(operatorKey.slice(2)), false);

  // 3. Upload private invoice PDF/text -> SHA-256 -> anchor on-chain
  const form = new FormData();
  const invoiceBytes = Buffer.from(`AgriSettleX Test Invoice ${Date.now()}`);
  form.append('document', new Blob([invoiceBytes], { type: 'application/pdf' }), 'harvest-invoice.pdf');
  form.append('agreementId', 'AGR-1');
  form.append('invoiceNumber', 'INV-TEST-901');
  form.append('amount', '15400');
  form.append('dueDate', '2026-12-20');

  const uploadRes = await fetch(`${apiBase}/invoices`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${farmerToken}` },
    body: form,
  });
  assert.equal(uploadRes.status, 201);
  const uploadData = await uploadRes.json();
  assert.equal(uploadData.anchored, true);
  assert.equal(uploadData.blockchainStatus, 'confirmed');
  assert.match(uploadData.documentHash, /^0x[0-9a-f]{64}$/);
  assert.match(uploadData.anchor.transactionHash, /^0x[0-9a-f]{64}$/);

  // 4. Duplicate invoice fingerprint blocked (409)
  const dupForm = new FormData();
  dupForm.append('document', new Blob([invoiceBytes], { type: 'application/pdf' }), 'harvest-invoice-copy.pdf');
  dupForm.append('agreementId', 'AGR-1');
  dupForm.append('invoiceNumber', 'INV-TEST-902');
  dupForm.append('amount', '15400');
  const dupRes = await fetch(`${apiBase}/invoices`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${farmerToken}` },
    body: dupForm,
  });
  assert.equal(dupRes.status, 409);

  // 5. Private file download access control (farmer & buyer allowed; transporter denied 403)
  const dlFarmer = await fetch(`${apiBase}/invoices/INV-TEST-901/document`, {
    headers: { Authorization: `Bearer ${farmerToken}` },
  });
  assert.equal(dlFarmer.status, 200);
  const dlTransporter = await fetch(`${apiBase}/invoices/INV-TEST-901/document`, {
    headers: { Authorization: `Bearer ${transporterToken}` },
  });
  assert.equal(dlTransporter.status, 403);

  // 6. On-chain document verification (anchored vs unanchored)
  const verifyHit = await fetch(`${apiBase}/blockchain/verify/${uploadData.documentHash}`, {
    headers: { Authorization: `Bearer ${buyerToken}` },
  });
  assert.equal(verifyHit.status, 200);
  const hitJson = await verifyHit.json();
  assert.equal(hitJson.verifiedOnChain, true);
  assert.equal(hitJson.status, 'verified');

  const unanchoredHash = ethers.keccak256(ethers.toUtf8Bytes('not-anchored-document'));
  const verifyMiss = await fetch(`${apiBase}/blockchain/verify/${unanchoredHash}`, {
    headers: { Authorization: `Bearer ${buyerToken}` },
  });
  assert.equal(verifyMiss.status, 200);
  const missJson = await verifyMiss.json();
  assert.equal(missJson.verifiedOnChain, false);
  assert.equal(missJson.status, 'not_found');

  // 7. Duplicate /anchor blocked (409)
  const dupAnchorRes = await fetch(`${apiBase}/blockchain/anchor`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ entityType: 'invoice', entityId: 'INV-TEST-901', documentHash: uploadData.documentHash }),
  });
  assert.equal(dupAnchorRes.status, 409);

  // 8. Workflow events: agreement accept, invoice review, shipment update, settlement approve/complete, dispute raise/resolve
  // Seed agreement 1 is already active; agreements must be pending to be accepted, so create a fresh one.
  const itLotRes = await fetch(`${apiBase}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({ cropName: 'Integration Wheat', quantity: 20, expectedPrice: 2000 }),
  });
  assert.equal(itLotRes.status, 201);
  const itLot = await itLotRes.json();
  const itAgrRes = await fetch(`${apiBase}/agreements`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
    body: JSON.stringify({ listingId: itLot.item.listing_id, quantity: 5 }),
  });
  assert.equal(itAgrRes.status, 201);
  const itAgr = await itAgrRes.json();
  const acceptRes = await fetch(`${apiBase}/agreements/${itAgr.item.agreement_id}/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
    body: '{}',
  });
  assert.equal(acceptRes.status, 200);
  const acceptJson = await acceptRes.json();
  assert.match(acceptJson.blockchainEvent.transactionHash, /^0x[0-9a-f]{64}$/);
  assert.match(acceptJson.blockchainEvent.eventHash, /^0x[0-9a-f]{64}$/);

  const verifyEvRes = await fetch(`${apiBase}/blockchain/verify-event/${acceptJson.blockchainEvent.eventHash}`, {
    headers: { Authorization: `Bearer ${buyerToken}` },
  });
  assert.equal(verifyEvRes.status, 200);
  const verifyEvJson = await verifyEvRes.json();
  assert.equal(verifyEvJson.verifiedOnChain, true);

  const invReviewRes = await fetch(`${apiBase}/invoices/INV-TEST-901/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
    body: JSON.stringify({ decision: 'accepted' }),
  });
  assert.equal(invReviewRes.status, 200);
  const invReviewJson = await invReviewRes.json();
  assert.equal(invReviewJson.blockchainEvent.eventType, 'INVOICE_ACCEPTED');

  const settleApproveRes = await fetch(`${apiBase}/settlements/batches/SET-1/approve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
    body: '{}',
  });
  assert.equal(settleApproveRes.status, 200);
  const settleJson = await settleApproveRes.json();
  assert.match(settleJson.notice, /No funds or tokens were transferred/i);
  assert.equal(settleJson.blockchainEvent.eventType, 'SETTLEMENT_APPROVED');

  const disputeRes = await fetch(`${apiBase}/disputes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
    body: JSON.stringify({ entityType: 'invoice', entityId: 'INV-TEST-901', description: 'Moisture variance inspection' }),
  });
  assert.equal(disputeRes.status, 201);
  const disputeJson = await disputeRes.json();
  assert.equal(disputeJson.blockchainEvent.eventType, 'DISPUTE_RAISED');

  const resolveRes = await fetch(`${apiBase}/disputes/${disputeJson.item.dispute_id}/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ resolution: 'Resolved after lab retest' }),
  });
  assert.equal(resolveRes.status, 200);
  const resolveJson = await resolveRes.json();
  assert.equal(resolveJson.blockchainEvent.eventType, 'DISPUTE_RESOLVED');

  const financierToken = await loginAs('financier@agrisettlex.demo');

  // 9. Farmer creates crop listing -> Buyer creates agreement (AGREEMENT_CREATED + linked shipment)
  const listingRes = await fetch(`${apiBase}/listings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({
      cropName: 'Audit Basmati Rice',
      quantity: 25,
      expectedPrice: 890,
      location: 'Punjab Hub',
    }),
  });
  assert.equal(listingRes.status, 201);
  const listingJson = await listingRes.json();

  const createAgrRes = await fetch(`${apiBase}/agreements`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
    body: JSON.stringify({
      listingId: listingJson.item.listing_id,
      quantity: 10,
      deliveryDate: '2026-12-28',
    }),
  });
  assert.equal(createAgrRes.status, 201);
  const createAgrJson = await createAgrRes.json();
  assert.equal(createAgrJson.blockchainEvent.eventType, 'AGREEMENT_CREATED');
  assert.match(createAgrJson.blockchainEvent.transactionHash, /^0x[0-9a-f]{64}$/);
  const newAgrId = createAgrJson.item.agreement_id;
  // Invoices and delivery confirmation require an accepted agreement.
  const newAgrAccept = await fetch(`${apiBase}/agreements/${newAgrId}/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
    body: '{}',
  });
  assert.equal(newAgrAccept.status, 200);

  // 10. Upload invoice with autoAnchor=false -> verify not_anchored -> manually anchor via /blockchain/anchor
  const deferredForm = new FormData();
  const deferredBytes = Buffer.from(`Deferred Invoice ${Date.now()}`);
  deferredForm.append('document', new Blob([deferredBytes], { type: 'application/pdf' }), 'deferred-inv.pdf');
  deferredForm.append('agreementId', String(newAgrId));
  deferredForm.append('invoiceNumber', 'INV-TEST-DEF-902');
  deferredForm.append('amount', '8900');
  deferredForm.append('autoAnchor', 'false');

  const deferredRes = await fetch(`${apiBase}/invoices`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${farmerToken}` },
    body: deferredForm,
  });
  assert.equal(deferredRes.status, 201);
  const deferredJson = await deferredRes.json();
  assert.equal(deferredJson.anchored, false);
  assert.equal(deferredJson.blockchainStatus, 'not_anchored');

  const invListBefore = await (
    await fetch(`${apiBase}/invoices`, { headers: { Authorization: `Bearer ${farmerToken}` } })
  ).json();
  const deferredRowBefore = invListBefore.items.find((r) => r.invoice_number === 'INV-TEST-DEF-902');
  assert.equal(deferredRowBefore.blockchain_status, 'not_anchored');

  const manualAnchorRes = await fetch(`${apiBase}/blockchain/anchor`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({
      entityType: 'invoice',
      entityId: 'INV-TEST-DEF-902',
      documentHash: deferredJson.documentHash,
    }),
  });
  assert.equal(manualAnchorRes.status, 201);
  const manualAnchorJson = await manualAnchorRes.json();
  assert.equal(manualAnchorJson.anchor.status, 'confirmed');
  assert.match(manualAnchorJson.anchor.transactionHash, /^0x[0-9a-f]{64}$/);

  // 11. Financier duplicate shield screening (by invoice number, SHA-256 hash, and clean miss)
  const dupByHashRes = await fetch(
    `${apiBase}/invoices/check-duplicate?query=${encodeURIComponent(uploadData.documentHash)}`,
    { headers: { Authorization: `Bearer ${financierToken}` } }
  );
  assert.equal(dupByHashRes.status, 200);
  const dupByHashJson = await dupByHashRes.json();
  assert.equal(dupByHashJson.duplicateDetected, true);
  assert.equal(dupByHashJson.verifiedOnChain, true);

  const dupMissRes = await fetch(`${apiBase}/invoices/check-duplicate?query=INV-DOES-NOT-EXIST-999`, {
    headers: { Authorization: `Bearer ${financierToken}` },
  });
  assert.equal(dupMissRes.status, 200);
  const dupMissJson = await dupMissRes.json();
  assert.equal(dupMissJson.duplicateDetected, false);
  assert.equal(dupMissJson.verifiedOnChain, false);

  // 12. Failed anchor persistence -> recovery retry
  await (await contract.setOperator(operator.address, false)).wait();
  const failForm = new FormData();
  const failBytes = Buffer.from(`Retry Invoice ${Date.now()}`);
  failForm.append('document', new Blob([failBytes], { type: 'application/pdf' }), 'retry-inv.pdf');
  failForm.append('agreementId', String(newAgrId));
  failForm.append('invoiceNumber', 'INV-TEST-RETRY-903');
  failForm.append('amount', '3200');
  const failUploadRes = await fetch(`${apiBase}/invoices`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${farmerToken}` },
    body: failForm,
  });
  assert.equal(failUploadRes.status, 201);
  const failUploadJson = await failUploadRes.json();
  assert.equal(failUploadJson.anchored, false);
  assert.equal(failUploadJson.blockchainStatus, 'failed');

  const invListFailed = await (
    await fetch(`${apiBase}/invoices`, { headers: { Authorization: `Bearer ${farmerToken}` } })
  ).json();
  const failedRow = invListFailed.items.find((r) => r.invoice_number === 'INV-TEST-RETRY-903');
  assert.equal(failedRow.blockchain_status, 'failed');

  // Re-authorize operator and retry anchoring same hash -> transitions failed -> confirmed
  await (await contract.setOperator(operator.address, true)).wait();
  const retryAnchorRes = await fetch(`${apiBase}/blockchain/anchor`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${farmerToken}` },
    body: JSON.stringify({
      entityType: 'invoice',
      entityId: 'INV-TEST-RETRY-903',
      documentHash: failUploadJson.documentHash,
    }),
  });
  assert.equal(retryAnchorRes.status, 201);
  const invListRecovered = await (
    await fetch(`${apiBase}/invoices`, { headers: { Authorization: `Bearer ${farmerToken}` } })
  ).json();
  const recoveredRow = invListRecovered.items.find((r) => r.invoice_number === 'INV-TEST-RETRY-903');
  assert.equal(recoveredRow.blockchain_status, 'confirmed');

  // 13. Shipments update + Buyer confirm delivery + Settlement obligations/complete + Admin participants
  const shpList = await (
    await fetch(`${apiBase}/shipments`, { headers: { Authorization: `Bearer ${transporterToken}` } })
  ).json();
  const newShp = shpList.items.find((s) => Number(s.agreement_id) === Number(newAgrId));
  assert.ok(newShp);
  assert.equal(newShp.crop_name, 'Audit Basmati Rice');

  const shpUpdateRes = await fetch(`${apiBase}/shipments/${newShp.shipment_id}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${transporterToken}` },
    body: JSON.stringify({ status: 'in_transit' }),
  });
  assert.equal(shpUpdateRes.status, 200);
  assert.equal((await shpUpdateRes.json()).blockchainEvent.eventType, 'SHIPMENT_IN_TRANSIT');

  const confirmDelRes = await fetch(`${apiBase}/agreements/${newAgrId}/confirm-delivery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${buyerToken}` },
    body: '{}',
  });
  assert.equal(confirmDelRes.status, 200);
  const confirmDelJson = await confirmDelRes.json();
  assert.equal(confirmDelJson.blockchainEvent.eventType, 'DELIVERY_CONFIRMED');

  const agrListAfter = await (
    await fetch(`${apiBase}/agreements`, { headers: { Authorization: `Bearer ${buyerToken}` } })
  ).json();
  const agrRowAfter = agrListAfter.items.find((a) => Number(a.agreement_id) === Number(newAgrId));
  assert.equal(agrRowAfter.delivery_status, 'delivered');

  const obligRes = await fetch(`${apiBase}/settlements/obligations`, {
    headers: { Authorization: `Bearer ${financierToken}` },
  });
  assert.equal(obligRes.status, 200);
  const obligJson = await obligRes.json();
  assert.ok(Array.isArray(obligJson.items) && obligJson.items.length >= 1);

  const completeRes = await fetch(`${apiBase}/settlements/batches/SET-1/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: '{}',
  });
  assert.equal(completeRes.status, 200);
  assert.equal((await completeRes.json()).blockchainEvent.eventType, 'SETTLEMENT_COMPLETED');

  const adminPartOk = await fetch(`${apiBase}/admin/participants`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminPartOk.status, 200);
  const adminPartDenied = await fetch(`${apiBase}/admin/participants`, {
    headers: { Authorization: `Bearer ${farmerToken}` },
  });
  assert.equal(adminPartDenied.status, 403);

  // 14. Role-scoped vs Admin blockchain ledger check
  const adminEvents = await (
    await fetch(`${apiBase}/blockchain/events`, { headers: { Authorization: `Bearer ${adminToken}` } })
  ).json();
  const farmerEvents = await (
    await fetch(`${apiBase}/blockchain/events`, { headers: { Authorization: `Bearer ${farmerToken}` } })
  ).json();
  assert.ok(adminEvents.items.length > farmerEvents.items.length);

  // 15. Honest 503 with meaningful message when contract address is cleared
  env.contractAddress = '';
  const unconfiguredVerify = await fetch(`${apiBase}/blockchain/verify/${uploadData.documentHash}`, {
    headers: { Authorization: `Bearer ${farmerToken}` },
  });
  assert.equal(unconfiguredVerify.status, 503);
  const unconfiguredJson = await unconfiguredVerify.json();
  assert.match(unconfiguredJson.error, /AGRISETTLEX_CONTRACT_ADDRESS/);
});

test('pre-deployment validation enforces Polygon Amoy (80002) and wallet consistency without leaking keys', () => {
  const { validateBlockchainEnv } = require('../scripts/check-blockchain-env');
  const testDeployerKey = ethers.Wallet.createRandom().privateKey;
  const testOperatorWallet = ethers.Wallet.createRandom();
  const wrongAddress = ethers.Wallet.createRandom().address;

  const mainnetFail = validateBlockchainEnv({
    POLYGON_AMOY_RPC_URL: 'https://polygon-rpc.com',
    POLYGON_AMOY_CHAIN_ID: '137',
    DEPLOYER_PRIVATE_KEY: testDeployerKey,
    BLOCKCHAIN_PRIVATE_KEY: testOperatorWallet.privateKey,
    BLOCKCHAIN_OPERATOR_ADDRESS: testOperatorWallet.address,
  });
  assert.equal(mainnetFail.ready, false);
  assert.ok(mainnetFail.errors.some((e) => /Mainnet|137/i.test(e)));

  const mismatchFail = validateBlockchainEnv({
    POLYGON_AMOY_RPC_URL: 'https://rpc-amoy.polygon.technology',
    POLYGON_AMOY_CHAIN_ID: '80002',
    DEPLOYER_PRIVATE_KEY: testDeployerKey,
    BLOCKCHAIN_PRIVATE_KEY: testOperatorWallet.privateKey,
    BLOCKCHAIN_OPERATOR_ADDRESS: wrongAddress,
  });
  assert.equal(mismatchFail.ready, false);
  assert.ok(mismatchFail.errors.some((e) => /Wallet mismatch/i.test(e)));

  const amoyReady = validateBlockchainEnv({
    POLYGON_AMOY_RPC_URL: 'https://rpc-amoy.polygon.technology',
    POLYGON_AMOY_CHAIN_ID: '80002',
    DEPLOYER_PRIVATE_KEY: testDeployerKey,
    BLOCKCHAIN_PRIVATE_KEY: testOperatorWallet.privateKey,
    BLOCKCHAIN_OPERATOR_ADDRESS: testOperatorWallet.address,
  });
  assert.equal(amoyReady.ready, true);
  assert.equal(amoyReady.variables.BLOCKCHAIN_OPERATOR_ADDRESS.matchesOperatorKey, true);
  assert.equal(JSON.stringify(amoyReady).includes(testDeployerKey.slice(2)), false);
  assert.equal(JSON.stringify(amoyReady).includes(testOperatorWallet.privateKey.slice(2)), false);
});

test('LOCAL BLOCKCHAIN DEMO deploys AgriSettleXRegistry locally, anchors invoice SHA-256, verifies fingerprint, and retrieves live EVM receipt', async (t) => {
  process.env.DB_MODE = 'memory';
  process.env.BLOCKCHAIN_CONFIRMATIONS = '1';

  const env = require('../src/config/env');
  const prevEnv = { ...env };
  const {
    ensureLocalBlockchainStarted,
    stopLocalBlockchain,
  } = require('../src/services/local-blockchain.service');

  const localState = await ensureLocalBlockchainStarted();
  assert.equal(localState.started, true);
  assert.equal(localState.chainId, 31337);
  assert.match(localState.contractAddress, /^0x[0-9a-fA-F]{40}$/);
  assert.match(localState.deployTxHash, /^0x[0-9a-fA-F]{64}$/);
  assert.match(localState.authorizeTxHash, /^0x[0-9a-fA-F]{64}$/);

  const app = require('../src/app');
  const apiServer = http.createServer(app);
  await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve));
  const apiPort = apiServer.address().port;
  const apiBase = `http://127.0.0.1:${apiPort}/api/v1`;
  const uploadedSnapshot = new Set(fs.existsSync(env.uploadDir) ? fs.readdirSync(env.uploadDir) : []);

  t.after(async () => {
    Object.assign(env, prevEnv);
    if (fs.existsSync(env.uploadDir)) {
      for (const f of fs.readdirSync(env.uploadDir)) {
        if (!uploadedSnapshot.has(f)) {
          fs.unlinkSync(path.join(env.uploadDir, f));
        }
      }
    }
    await new Promise((resolve) => apiServer.close(resolve));
    await stopLocalBlockchain();
  });

  const loginRes = await fetch(`${apiBase}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'farmer@agrisettlex.demo', password: process.env.DEMO_PASSWORD || 'Demo@12345' }),
  });
  assert.equal(loginRes.status, 200);
  const { token } = await loginRes.json();

  // Check status reflects LOCAL BLOCKCHAIN DEMO and never Polygon mainnet/Amoy explorer
  const statusRes = await fetch(`${apiBase}/blockchain/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(statusRes.status, 200);
  const status = await statusRes.json();
  assert.equal(status.mode, 'local');
  assert.equal(status.isLocalDemo, true);
  assert.equal(status.demoBadge, 'LOCAL BLOCKCHAIN DEMO');
  assert.equal(status.chainId, 31337);
  assert.equal(status.explorer, null);
  assert.equal(status.contractDeployed, true);
  assert.equal(status.operatorAuthorized, true);

  // Anchor invoice and verify real local EVM transaction + receipt retrieval
  const form = new FormData();
  form.append('document', new Blob([Buffer.from(`Local Demo Invoice ${Date.now()}`)], { type: 'application/pdf' }), 'local-demo-inv.pdf');
  form.append('agreementId', 'AGR-1');
  form.append('invoiceNumber', 'INV-LOCAL-DEMO-001');
  form.append('amount', '18250');

  const invRes = await fetch(`${apiBase}/invoices`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  assert.equal(invRes.status, 201);
  const invData = await invRes.json();
  assert.equal(invData.anchored, true);
  assert.equal(invData.anchor.isLocalDemo, true);
  assert.equal(invData.anchor.chainId, 31337);
  assert.equal(invData.anchor.explorerUrl, null);
  assert.match(invData.anchor.transactionHash, /^0x[0-9a-f]{64}$/);

  const verifyRes = await fetch(`${apiBase}/blockchain/verify/${invData.documentHash}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(verifyRes.status, 200);
  const verifyJson = await verifyRes.json();
  assert.equal(verifyJson.verifiedOnChain, true);
  assert.equal(verifyJson.status, 'verified');

  const receiptRes = await fetch(`${apiBase}/blockchain/receipt/${invData.anchor.transactionHash}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(receiptRes.status, 200);
  const { receipt } = await receiptRes.json();
  assert.equal(receipt.transactionHash, invData.anchor.transactionHash);
  assert.equal(receipt.status, 1);
  assert.equal(receipt.isLocalDemo, true);
  assert.equal(receipt.chainId, 31337);
  assert.equal(receipt.network, 'Hardhat Local EVM');
  assert.ok(Number(receipt.gasUsed) > 0);

  // Verify restart + rehydration distinguishes reconstructed contract state from historical tx receipts
  const oldTxHash = invData.anchor.transactionHash;
  await stopLocalBlockchain();
  const rehydratedState = await ensureLocalBlockchainStarted({
    db: {
      pool: true,
      query: async (sql) => {
        if (String(sql).includes('FROM blockchain_anchors')) {
          return { rows: [{ entity_type: 'invoice', entity_id: 'INV-LOCAL-DEMO-001', document_hash: invData.documentHash }] };
        }
        return { rows: [] };
      },
    },
  });
  assert.equal(rehydratedState.rehydratedAnchors, 1);

  const verifyAfterRestart = await fetch(`${apiBase}/blockchain/verify/${invData.documentHash}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(verifyAfterRestart.status, 200);
  const verifyRestartJson = await verifyAfterRestart.json();
  assert.equal(verifyRestartJson.verifiedOnChain, true);
  assert.equal(verifyRestartJson.recordedInDatabase, true);
  assert.equal(verifyRestartJson.historicalReceiptAvailable, false);

  const oldReceiptAfterRestart = await fetch(`${apiBase}/blockchain/receipt/${oldTxHash}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(oldReceiptAfterRestart.status, 404);
});
