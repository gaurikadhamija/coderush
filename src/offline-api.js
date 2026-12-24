/* AgriSettleX Offline Self-Contained Client Engine (file:// & localStorage compatible)
 * Replaces remote HTTP API, backend JWT server, Cloud SQL, Firebase popup, and Hardhat RPC
 * with deterministic in-browser persistence and pure-JS RFC-6234 SHA-256 hashing.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'agrisettlex_offline_db_v1';
  const TOKEN_KEY = 'agrisettlex_offline_token_v1';
  const FILES_STORAGE_KEY = 'agrisettlex_offline_files_v1';
  const CONTACT_KEY = 'agrisettlex_offline_contacts_v1';

  /* ---------- Safe Storage (works even if file:// restricts localStorage) ---------- */
  const memStore = new Map();
  function safeGet(key) {
    try {
      const v = window.localStorage.getItem(key);
      if (v !== null) return v;
    } catch {
      /* fallback to memory */
    }
    return memStore.has(key) ? memStore.get(key) : null;
  }
  function safeSet(key, val) {
    memStore.set(key, val);
    try {
      window.localStorage.setItem(key, val);
      return true;
    } catch {
      return false;
    }
  }
  function safeRemove(key) {
    memStore.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }

  /* ---------- Pure-JS RFC-6234 SHA-256 (no crypto.subtle or secure context needed) ---------- */
  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function sha256BytesHex(inputBytes) {
    const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(bytes);
    padded[bytes.length] = 0x80;

    const view = new DataView(padded.buffer);
    const highBits = Math.floor(bitLen / 0x100000000);
    const lowBits = bitLen >>> 0;
    view.setUint32(paddedLen - 8, highBits, false);
    view.setUint32(paddedLen - 4, lowBits, false);

    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const w = new Uint32Array(64);

    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i += 1) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i += 1) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0;
      let b = h1;
      let c = h2;
      let d = h3;
      let e = h4;
      let f = h5;
      let g = h6;
      let h = h7;

      for (let i = 0; i < 64; i += 1) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    const out = [h0, h1, h2, h3, h4, h5, h6, h7]
      .map((n) => n.toString(16).padStart(8, '0'))
      .join('');
    return `0x${out}`;
  }

  function stringToUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str));
    }
    const s = unescape(encodeURIComponent(String(str)));
    const arr = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i += 1) {
      arr[i] = s.charCodeAt(i);
    }
    return arr;
  }

  function sha256TextHex(text) {
    return sha256BytesHex(stringToUtf8Bytes(text));
  }

  function bytesToBase64(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToUint8(b64) {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      arr[i] = bin.charCodeAt(i);
    }
    return arr;
  }

  function hashPassword(pw) {
    return sha256TextHex(`agrisettlex-offline-salt-v1:${pw}`);
  }

  window.AgriSettleXSha256Bytes = sha256BytesHex;
  window.AgriSettleXSha256Text = sha256TextHex;

  /* ---------- Private Uploaded File Store (memory + localStorage best-effort) ---------- */
  const memoryFiles = new Map();
  function readFileStore() {
    const raw = safeGet(FILES_STORAGE_KEY);
    if (!raw) return {};
    try {
      return JSON.parse(raw) || {};
    } catch {
      return {};
    }
  }
  function savePrivateFile(storageKey, meta) {
    memoryFiles.set(storageKey, meta);
    // Persist small files (< 750 KB raw) in localStorage so downloads survive reloads
    if (meta.base64 && meta.base64.length < 1024 * 1024) {
      const store = readFileStore();
      store[storageKey] = meta;
      safeSet(FILES_STORAGE_KEY, JSON.stringify(store));
    }
  }
  function getPrivateFile(storageKey) {
    if (memoryFiles.has(storageKey)) return memoryFiles.get(storageKey);
    const store = readFileStore();
    return store[storageKey] || null;
  }

  /* ---------- Seed Database ---------- */
  const CONTRACT_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
  const OPERATOR_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
  const CHAIN_ID = 31337;

  function createSeedDatabase() {
    const demoPwHash = hashPassword('Demo@12345');
    const deployTx = sha256TextHex('agrisettlex:deploy:contract:v1');

    const inv1Hash = sha256TextHex('INV-2026-101|AGR-881|28560|Harpreet Singh|HarvestMill Foods Ltd.');
    const inv1Tx = sha256TextHex('tx:anchor:INV-2026-101:block1');
    const inv2Hash = sha256TextHex('INV-2026-102|AGR-882|11480|Harpreet Singh|GrainCraft Mills');
    const inv3Hash = sha256TextHex('INV-2026-103|AGR-799|16200|Harpreet Singh|AgroExport Co.');
    const inv3Tx = sha256TextHex('tx:anchor:INV-2026-103:block2');
    const inv4Hash = sha256TextHex('INV-2026-104|AGR-883|20650|Lakshmi Devi FPO|HarvestMill Foods Ltd.');

    const ev1Hash = sha256TextHex('event:AGREEMENT_ACCEPTED:AGR-881');
    const ev1Tx = sha256TextHex('tx:event:AGR-881:block3');
    const ev2Hash = sha256TextHex('event:DELIVERY_CONFIRMED:SHP-512');
    const ev2Tx = sha256TextHex('tx:event:SHP-512:block4');
    const ev3Hash = sha256TextHex('event:SETTLEMENT_COMPLETED:SET-2026-08');
    const ev3Tx = sha256TextHex('tx:event:SET-2026-08:block5');

    const receipts = {};
    const makeReceipt = (txHash, blockNumber, gasUsed, logsCount) => ({
      transactionHash: txHash,
      blockNumber,
      blockHash: sha256TextHex(`block:${blockNumber}`),
      from: OPERATOR_ADDRESS,
      to: CONTRACT_ADDRESS,
      contractAddress: CONTRACT_ADDRESS,
      gasUsed: String(gasUsed),
      logsCount,
      status: 1,
      statusLabel: 'Confirmed',
      network: 'Hardhat Local EVM (Offline)',
      chainId: CHAIN_ID,
      isLocalDemo: true,
    });
    receipts[deployTx] = makeReceipt(deployTx, 1, 1482910, 2);
    receipts[inv1Tx] = makeReceipt(inv1Tx, 2, 74210, 1);
    receipts[inv3Tx] = makeReceipt(inv3Tx, 3, 73884, 1);
    receipts[ev1Tx] = makeReceipt(ev1Tx, 4, 68412, 1);
    receipts[ev2Tx] = makeReceipt(ev2Tx, 5, 69108, 1);
    receipts[ev3Tx] = makeReceipt(ev3Tx, 6, 71240, 1);

    const events = [
      {
        event_id: 1,
        record_type: 'anchor',
        event_type: 'DOCUMENT_ANCHORED',
        entity_type: 'invoice',
        entity_id: 'INV-2026-101',
        actor_name: 'Harpreet Singh',
        fingerprint: inv1Hash,
        transaction_hash: inv1Tx,
        block_number: 2,
        chain_id: CHAIN_ID,
        contract_address: CONTRACT_ADDRESS,
        status: 'confirmed',
        created_at: '2026-11-26T15:10:00.000Z',
        details: { note: 'Initial invoice SHA-256 anchored' },
      },
      {
        event_id: 2,
        record_type: 'anchor',
        event_type: 'DOCUMENT_ANCHORED',
        entity_type: 'invoice',
        entity_id: 'INV-2026-103',
        actor_name: 'Harpreet Singh',
        fingerprint: inv3Hash,
        transaction_hash: inv3Tx,
        block_number: 3,
        chain_id: CHAIN_ID,
        contract_address: CONTRACT_ADDRESS,
        status: 'confirmed',
        created_at: '2026-11-18T11:22:00.000Z',
        details: { note: 'Paid invoice anchored' },
      },
      {
        event_id: 3,
        record_type: 'workflow_event',
        event_type: 'AGREEMENT_ACCEPTED',
        entity_type: 'agreement',
        entity_id: 'AGR-881',
        actor_name: 'Harpreet Singh',
        fingerprint: ev1Hash,
        transaction_hash: ev1Tx,
        block_number: 4,
        chain_id: CHAIN_ID,
        contract_address: CONTRACT_ADDRESS,
        status: 'confirmed',
        created_at: '2026-11-25T09:15:00.000Z',
        details: { note: '42 MT Basmati Paddy purchase agreement approved' },
      },
      {
        event_id: 4,
        record_type: 'workflow_event',
        event_type: 'DELIVERY_CONFIRMED',
        entity_type: 'shipment',
        entity_id: 'SHP-512',
        actor_name: 'Vikram Rathore',
        fingerprint: ev2Hash,
        transaction_hash: ev2Tx,
        block_number: 5,
        chain_id: CHAIN_ID,
        contract_address: CONTRACT_ADDRESS,
        status: 'confirmed',
        created_at: '2026-11-26T14:20:00.000Z',
        details: { note: 'Weighbridge verified 42.0 MT at Sonipat silo' },
      },
      {
        event_id: 5,
        record_type: 'workflow_event',
        event_type: 'SETTLEMENT_COMPLETED',
        entity_type: 'settlement_batch',
        entity_id: 'SET-2026-08',
        actor_name: 'Siddharth Verma',
        fingerprint: ev3Hash,
        transaction_hash: ev3Tx,
        block_number: 6,
        chain_id: CHAIN_ID,
        contract_address: CONTRACT_ADDRESS,
        status: 'confirmed',
        created_at: '2026-11-18T16:40:00.000Z',
        details: { note: 'Net settlement batch settled across counterparties' },
      },
    ];

    return {
      seq: {
        user: 8,
        listing: 405,
        agreement: 884,
        invoice: 105,
        shipment: 515,
        obligation: 5,
        batch: 10,
        dispute: 5,
        event: 6,
      },
      users: [
        { user_id: 1, name: 'Harpreet Singh', email: 'farmer@agrisettlex.demo', role: 'farmer', address: 'GreenValley FPO · Karnal', passwordHash: demoPwHash },
        { user_id: 2, name: 'Ananya Deshmukh', email: 'buyer@agrisettlex.demo', role: 'buyer', address: 'HarvestMill Foods Ltd.', passwordHash: demoPwHash },
        { user_id: 3, name: 'Vikram Rathore', email: 'transporter@agrisettlex.demo', role: 'transporter', address: 'SwiftHaul Agri Logistics', passwordHash: demoPwHash },
        { user_id: 4, name: 'Meera Nair', email: 'warehouse@agrisettlex.demo', role: 'warehouse', address: 'Verdant Silo & Storage', passwordHash: demoPwHash },
        { user_id: 5, name: 'Rohan Kulkarni', email: 'financier@agrisettlex.demo', role: 'financier', address: 'AgriCredit Capital Partners', passwordHash: demoPwHash },
        { user_id: 6, name: 'Kavita Menon', email: 'insurer@agrisettlex.demo', role: 'insurer', address: 'MonsoonShield Parametric', passwordHash: demoPwHash },
        { user_id: 7, name: 'Siddharth Verma', email: 'admin@agrisettlex.demo', role: 'admin', address: 'AgriSettleX Network Ops', passwordHash: demoPwHash },
      ],
      listings: [
        { listing_id: 401, crop_name: 'Basmati Paddy (1121)', quantity: 42, grade: 'Grade A · 12.4% Moisture', location: 'Karnal, Haryana', expected_price: 680, farmer_id: 1, farmer_name: 'Harpreet Singh', status: 'available' },
        { listing_id: 402, crop_name: 'Sharbati Wheat', quantity: 28, grade: 'Grade A · 11.8% Moisture', location: 'Sehore, Madhya Pradesh', expected_price: 410, farmer_id: 1, farmer_name: 'Harpreet Singh', status: 'available' },
        { listing_id: 403, crop_name: 'Yellow Soybean (Non-GMO)', quantity: 35, grade: 'Grade A+ · 10.9% Moisture', location: 'Indore, Madhya Pradesh', expected_price: 590, farmer_id: 1, farmer_name: 'Lakshmi Devi FPO', status: 'available' },
        { listing_id: 404, crop_name: 'Organic Kabuli Chickpea', quantity: 18, grade: 'Export Grade · 11.2% Moisture', location: 'Nashik, Maharashtra', expected_price: 940, farmer_id: 1, farmer_name: 'Harpreet Singh', status: 'reserved' },
      ],
      agreements: [
        { agreement_id: 881, listing_id: 401, crop_name: 'Basmati Paddy (1121)', farmer_name: 'Harpreet Singh', buyer_name: 'HarvestMill Foods Ltd.', agreed_quantity: 42, received_quantity: 42, agreed_price: 680, status: 'approved', delivery_status: 'delivered' },
        { agreement_id: 882, listing_id: 402, crop_name: 'Sharbati Wheat', farmer_name: 'Harpreet Singh', buyer_name: 'GrainCraft Mills', agreed_quantity: 28, received_quantity: 27.6, agreed_price: 410, status: 'pending', delivery_status: 'in transit' },
        { agreement_id: 883, listing_id: 403, crop_name: 'Yellow Soybean (Non-GMO)', farmer_name: 'Lakshmi Devi FPO', buyer_name: 'HarvestMill Foods Ltd.', agreed_quantity: 35, received_quantity: 35, agreed_price: 590, status: 'approved', delivery_status: 'pending verification' },
      ],
      invoices: [
        { invoice_id: 101, invoice_number: 'INV-2026-101', agreement_id: 881, issuer_name: 'Harpreet Singh', buyer_name: 'HarvestMill Foods Ltd.', amount: 28560, due_date: '2026-12-08', status: 'accepted', document_hash: inv1Hash, blockchain_status: 'confirmed', transaction_hash: inv1Tx, block_number: 2, contract_address: CONTRACT_ADDRESS, chain_id: CHAIN_ID, storage_key: 'seed-inv-101', original_file_name: 'INV-2026-101-sample.txt' },
        { invoice_id: 102, invoice_number: 'INV-2026-102', agreement_id: 882, issuer_name: 'Harpreet Singh', buyer_name: 'GrainCraft Mills', amount: 11480, due_date: '2026-12-14', status: 'pending', document_hash: inv2Hash, blockchain_status: 'not_anchored', transaction_hash: null, block_number: null, contract_address: null, chain_id: null, storage_key: 'seed-inv-102', original_file_name: 'INV-2026-102-sample.txt' },
        { invoice_id: 103, invoice_number: 'INV-2026-103', agreement_id: 799, issuer_name: 'Harpreet Singh', buyer_name: 'AgroExport Co.', amount: 16200, due_date: '2026-11-18', status: 'paid', document_hash: inv3Hash, blockchain_status: 'confirmed', transaction_hash: inv3Tx, block_number: 3, contract_address: CONTRACT_ADDRESS, chain_id: CHAIN_ID, storage_key: 'seed-inv-103', original_file_name: 'INV-2026-103-sample.txt' },
        { invoice_id: 104, invoice_number: 'INV-2026-104', agreement_id: 883, issuer_name: 'Lakshmi Devi FPO', buyer_name: 'HarvestMill Foods Ltd.', amount: 20650, due_date: '2026-12-11', status: 'disputed', document_hash: inv4Hash, blockchain_status: 'not_anchored', transaction_hash: null, block_number: null, contract_address: null, chain_id: null, storage_key: null, original_file_name: null },
      ],
      shipments: [
        { shipment_id: 512, tracking_reference: 'SHP-512', agreement_id: 881, crop_name: 'Basmati Paddy (1121)', pickup_location: 'Karnal Mandi Gate 2', destination_location: 'HarvestMill Silo, Sonipat', delivery_date: '2026-11-26', status: 'delivered', agreed_quantity: 42 },
        { shipment_id: 513, tracking_reference: 'SHP-513', agreement_id: 882, crop_name: 'Sharbati Wheat', pickup_location: 'Sehore Collection Center', destination_location: 'GrainCraft Mill, Bhopal', delivery_date: '2026-11-29', status: 'in transit', agreed_quantity: 28 },
        { shipment_id: 514, tracking_reference: 'SHP-514', agreement_id: 883, crop_name: 'Yellow Soybean (Non-GMO)', pickup_location: 'Indore FPO Yard', destination_location: 'Verdant Warehouse, Dewas', delivery_date: '2026-12-01', status: 'dispatched', agreed_quantity: 35 },
      ],
      obligations: [
        { obligation_id: 1, debtor_name: 'HarvestMill Foods', creditor_name: 'Harpreet Singh', amount: 28560, invoice_number: 'INV-2026-101', invoice_id: 101, status: 'approved' },
        { obligation_id: 2, debtor_name: 'Harpreet Singh', creditor_name: 'SwiftHaul Logistics', amount: 4200, invoice_number: 'FRT-512', invoice_id: null, status: 'approved' },
        { obligation_id: 3, debtor_name: 'SwiftHaul Logistics', creditor_name: 'Verdant Silo', amount: 1850, invoice_number: 'STR-901', invoice_id: null, status: 'approved' },
        { obligation_id: 4, debtor_name: 'Verdant Silo', creditor_name: 'HarvestMill Foods', amount: 3100, invoice_number: 'FEE-304', invoice_id: null, status: 'pending' },
      ],
      settlementBatches: [
        { batch_id: 9, creator_name: 'HarvestMill Foods', total_amount: 37710, status: 'pending', created_at: '2026-11-27T10:00:00.000Z' },
        { batch_id: 8, creator_name: 'AgroExport Co.', total_amount: 19400, status: 'completed', created_at: '2026-11-18T14:00:00.000Z' },
      ],
      disputes: [
        { dispute_id: 1, dispute_code: 'EVD-01', created_at: '2026-11-25 09:15:00', category: 'Agreement Record', entity_type: 'agreement', entity_id: 'AGR-881', description: 'Purchase agreement signed for 42 MT Basmati Paddy at $680/MT.', resolution: null, status: 'approved' },
        { dispute_id: 2, dispute_code: 'EVD-02', created_at: '2026-11-26 14:20:00', category: 'Delivery Acknowledgement', entity_type: 'shipment', entity_id: 'SHP-512', description: 'Weighbridge verified 42.0 MT delivered at HarvestMill Silo, Sonipat.', resolution: null, status: 'approved' },
        { dispute_id: 3, dispute_code: 'EVD-03', created_at: '2026-11-26 16:05:00', category: 'Quality Report', entity_type: 'invoice', entity_id: 'INV-2026-101', description: 'Moisture measured at 12.4%; grade A specification satisfied.', resolution: null, status: 'completed' },
        { dispute_id: 4, dispute_code: 'EVD-04', created_at: '2026-11-27 10:12:00', category: 'Dispute Update', entity_type: 'invoice', entity_id: 'INV-2026-104', description: 'Duplicate invoice fingerprint detected during pre-settlement check; placed on review hold.', resolution: null, status: 'disputed' },
      ],
      chain: {
        blockNumber: 6,
        contractAddress: CONTRACT_ADDRESS,
        operatorAddress: OPERATOR_ADDRESS,
        deployTxHash: deployTx,
        events,
        receipts,
        anchoredHashes: {
          [inv1Hash.toLowerCase()]: 1,
          [inv3Hash.toLowerCase()]: 2,
        },
        workflowEventHashes: {
          [ev1Hash.toLowerCase()]: 3,
          [ev2Hash.toLowerCase()]: 4,
          [ev3Hash.toLowerCase()]: 5,
        },
      },
    };
  }

  function loadDB() {
    const raw = safeGet(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.users && parsed.chain && parsed.seq) {
          return parsed;
        }
      } catch {
        /* reset corrupt state */
      }
    }
    const seed = createSeedDatabase();
    safeSet(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }

  function saveDB(db) {
    safeSet(STORAGE_KEY, JSON.stringify(db));
  }

  function parseNumericId(value) {
    if (typeof value === 'number') return value;
    const match = String(value || '').match(/(\d+)$/);
    return match ? Number(match[1]) : NaN;
  }

  function publicUser(u) {
    return {
      id: u.user_id,
      user_id: u.user_id,
      fullName: u.name,
      name: u.name,
      email: u.email,
      role: u.role,
      address: u.address || '',
    };
  }

  function createSessionToken(user) {
    const payload = `${user.user_id}:${user.role}:${Date.now()}`;
    return `offline.${btoa(payload).replace(/=+$/, '')}`;
  }

  function decodeSessionUser(db, token) {
    if (!token || !String(token).startsWith('offline.')) return null;
    try {
      const b64 = String(token).slice('offline.'.length);
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const parts = atob(padded).split(':');
      const uid = Number(parts[0]);
      return db.users.find((u) => u.user_id === uid) || null;
    } catch {
      return null;
    }
  }

  function mineReceipt(db, txHash, gasUsed) {
    db.chain.blockNumber += 1;
    const bn = db.chain.blockNumber;
    const receipt = {
      transactionHash: txHash,
      blockNumber: bn,
      blockHash: sha256TextHex(`block:${bn}:${txHash}`),
      from: db.chain.operatorAddress,
      to: db.chain.contractAddress,
      contractAddress: db.chain.contractAddress,
      gasUsed: String(gasUsed || 68420 + (bn * 137) % 9000),
      logsCount: 1,
      status: 1,
      statusLabel: 'Confirmed',
      network: 'Hardhat Local EVM (Offline)',
      chainId: CHAIN_ID,
      isLocalDemo: true,
    };
    db.chain.receipts[txHash] = receipt;
    return receipt;
  }

  function appendWorkflowEvent(db, { entityType, entityId, eventType, actorName, details }) {
    const nowIso = new Date().toISOString();
    const canonical = JSON.stringify({ entityType, entityId: String(entityId), eventType, details: details || {}, ts: nowIso });
    const fingerprint = sha256TextHex(canonical);
    const txHash = sha256TextHex(`tx:${fingerprint}:${db.chain.blockNumber + 1}`);
    const receipt = mineReceipt(db, txHash, 69200);
    const eventId = db.seq.event++;
    const ev = {
      event_id: eventId,
      record_type: 'workflow_event',
      event_type: eventType,
      entity_type: entityType,
      entity_id: String(entityId),
      actor_name: actorName || 'Operator',
      fingerprint,
      transaction_hash: txHash,
      block_number: receipt.blockNumber,
      chain_id: CHAIN_ID,
      contract_address: db.chain.contractAddress,
      status: 'confirmed',
      created_at: nowIso,
      details: details || {},
    };
    db.chain.events.unshift(ev);
    db.chain.workflowEventHashes[fingerprint.toLowerCase()] = eventId;
    return {
      ...ev,
      eventType,
      entityType,
      entityId: String(entityId),
      transactionHash: txHash,
      blockNumber: receipt.blockNumber,
      eventHash: fingerprint,
    };
  }

  function anchorDocumentOnChain(db, { entityType, entityId, documentHash, actorName }) {
    const normHash = String(documentHash || '').toLowerCase();
    if (!/^0x[0-9a-f]{64}$/.test(normHash)) {
      throw new Error('Invalid SHA-256 fingerprint. Expected 0x followed by 64 hex characters.');
    }
    const existingEventId = db.chain.anchoredHashes[normHash];
    if (existingEventId) {
      const existing = db.chain.events.find((e) => e.event_id === existingEventId);
      if (existing) {
        return {
          ...existing,
          transactionHash: existing.transaction_hash,
          blockNumber: existing.block_number,
          documentHash: existing.fingerprint,
          alreadyAnchored: true,
        };
      }
    }
    const nowIso = new Date().toISOString();
    const txHash = sha256TextHex(`tx:anchor:${normHash}:${db.chain.blockNumber + 1}`);
    const receipt = mineReceipt(db, txHash, 74850);
    const eventId = db.seq.event++;
    const ev = {
      event_id: eventId,
      record_type: 'anchor',
      event_type: 'DOCUMENT_ANCHORED',
      entity_type: entityType || 'invoice',
      entity_id: String(entityId || ''),
      actor_name: actorName || 'Operator',
      fingerprint: normHash,
      transaction_hash: txHash,
      block_number: receipt.blockNumber,
      chain_id: CHAIN_ID,
      contract_address: db.chain.contractAddress,
      status: 'confirmed',
      created_at: nowIso,
      details: { entityType, entityId: String(entityId || '') },
    };
    db.chain.events.unshift(ev);
    db.chain.anchoredHashes[normHash] = eventId;
    return {
      ...ev,
      transactionHash: txHash,
      blockNumber: receipt.blockNumber,
      documentHash: normHash,
    };
  }

  /* ---------- Offline Client API (exact interface expected by app.js & workspace.js) ---------- */
  let memoryToken = null;

  function setToken(token) {
    memoryToken = token || null;
    if (memoryToken) safeSet(TOKEN_KEY, memoryToken);
    else safeRemove(TOKEN_KEY);
  }
  function getToken() {
    return memoryToken;
  }
  function requireActor(db) {
    const u = decodeSessionUser(db, memoryToken);
    if (!u) throw new Error('Please sign in to perform this action.');
    return u;
  }

  const api = {
    baseUrl: 'offline://localStorage',
    setToken,
    getToken,
    request: async () => {
      throw new Error('Direct HTTP requests are disabled in standalone offline mode.');
    },
    logout: () => setToken(null),

    login: async ({ email, password }) => {
      const db = loadDB();
      const normEmail = String(email || '').trim().toLowerCase();
      const user = db.users.find((u) => u.email.toLowerCase() === normEmail);
      if (!user) throw new Error('Account not found. Try a Quick Demo role or create a new account.');
      if (user.passwordHash !== hashPassword(String(password || ''))) {
        throw new Error('Invalid password. For demo accounts, use Demo@12345.');
      }
      const token = createSessionToken(user);
      setToken(token);
      return { token, user: publicUser(user) };
    },

    register: async ({ fullName, email, password, role }) => {
      const db = loadDB();
      const normEmail = String(email || '').trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normEmail)) {
        throw new Error('An account with this email already exists.');
      }
      const user = {
        user_id: db.seq.user++,
        name: String(fullName || '').trim(),
        email: normEmail,
        role: role || 'farmer',
        address: 'Self-Registered Offline Account',
        passwordHash: hashPassword(String(password || '')),
      };
      db.users.push(user);
      saveDB(db);
      const token = createSessionToken(user);
      setToken(token);
      return { token, user: publicUser(user) };
    },

    firebaseLogin: async (idToken) => {
      // Offline Google Demo Sign-In: maps token or falls back to Farmer demo account
      const db = loadDB();
      const roleMatch = String(idToken || '').match(/offline-google:([a-z]+)/i);
      const role = roleMatch ? roleMatch[1].toLowerCase() : 'farmer';
      const user = db.users.find((u) => u.role === role) || db.users[0];
      const token = createSessionToken(user);
      setToken(token);
      return { token, user: publicUser(user) };
    },

    me: async () => {
      const db = loadDB();
      const user = requireActor(db);
      return { user: publicUser(user) };
    },

    dashboardOverview: async () => {
      const db = loadDB();
      return {
        listingsCount: db.listings.length,
        agreementsCount: db.agreements.length,
        invoicesCount: db.invoices.length,
        shipmentsCount: db.shipments.length,
        batchesCount: db.settlementBatches.length,
        disputesCount: db.disputes.length,
      };
    },

    listings: async () => {
      const db = loadDB();
      return { items: db.listings.slice() };
    },

    createListing: async ({ cropName, quantity, expectedPrice, location, grade }) => {
      const db = loadDB();
      const actor = requireActor(db);
      const item = {
        listing_id: db.seq.listing++,
        crop_name: String(cropName || '').trim(),
        quantity: Number(quantity) || 0,
        grade: grade || 'Grade A · Verified Lot',
        location: String(location || 'Farm Gate').trim(),
        expected_price: Number(expectedPrice) || 0,
        farmer_id: actor.user_id,
        farmer_name: actor.name,
        status: 'available',
      };
      db.listings.unshift(item);
      saveDB(db);
      return { item };
    },

    agreements: async () => {
      const db = loadDB();
      return { items: db.agreements.slice() };
    },

    createAgreement: async ({ listingId, quantity }) => {
      const db = loadDB();
      const actor = requireActor(db);
      const lid = parseNumericId(listingId);
      const listing = db.listings.find((l) => l.listing_id === lid);
      if (!listing) throw new Error('Crop listing not found.');
      const qty = Number(quantity) || listing.quantity;
      const item = {
        agreement_id: db.seq.agreement++,
        listing_id: listing.listing_id,
        crop_name: listing.crop_name,
        farmer_name: listing.farmer_name,
        buyer_name: actor.address || actor.name,
        agreed_quantity: qty,
        received_quantity: qty,
        agreed_price: listing.expected_price,
        status: 'pending',
        delivery_status: 'pending',
      };
      db.agreements.unshift(item);
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'agreement',
        entityId: `AGR-${item.agreement_id}`,
        eventType: 'AGREEMENT_CREATED',
        actorName: actor.name,
        details: { crop: item.crop_name, quantity: qty },
      });
      saveDB(db);
      return { item, blockchainEvent };
    },

    acceptAgreement: async (id) => {
      const db = loadDB();
      const actor = requireActor(db);
      const aid = parseNumericId(id);
      const agr = db.agreements.find((a) => a.agreement_id === aid);
      if (!agr) throw new Error('Agreement not found.');
      agr.status = 'approved';
      if (!db.shipments.some((s) => s.agreement_id === agr.agreement_id)) {
        const sid = db.seq.shipment++;
        db.shipments.unshift({
          shipment_id: sid,
          tracking_reference: `SHP-${sid}`,
          agreement_id: agr.agreement_id,
          crop_name: agr.crop_name,
          pickup_location: 'Origin Farm Gate',
          destination_location: agr.buyer_name,
          delivery_date: new Date().toISOString().slice(0, 10),
          status: 'dispatched',
          agreed_quantity: agr.agreed_quantity,
        });
      }
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'agreement',
        entityId: `AGR-${agr.agreement_id}`,
        eventType: 'AGREEMENT_ACCEPTED',
        actorName: actor.name,
        details: { status: 'approved' },
      });
      saveDB(db);
      return { item: agr, blockchainEvent };
    },

    confirmAgreementDelivery: async (id) => {
      const db = loadDB();
      const actor = requireActor(db);
      const aid = parseNumericId(id);
      const agr = db.agreements.find((a) => a.agreement_id === aid);
      if (!agr) throw new Error('Agreement not found.');
      agr.delivery_status = 'delivered';
      agr.received_quantity = agr.agreed_quantity;
      const shp = db.shipments.find((s) => s.agreement_id === agr.agreement_id);
      if (shp) shp.status = 'delivered';
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'agreement',
        entityId: `AGR-${agr.agreement_id}`,
        eventType: 'DELIVERY_CONFIRMED',
        actorName: actor.name,
        details: { receivedQty: agr.received_quantity },
      });
      saveDB(db);
      return { item: agr, blockchainEvent };
    },

    invoices: async () => {
      const db = loadDB();
      return { items: db.invoices.slice() };
    },

    checkInvoiceDuplicate: async (query) => {
      const db = loadDB();
      const q = String(query || '').trim();
      const qLower = q.toLowerCase();
      const matches = db.invoices.filter(
        (inv) =>
          inv.invoice_number.toLowerCase() === qLower ||
          (inv.document_hash && inv.document_hash.toLowerCase() === qLower)
      );
      const hasOnChain = matches.some((m) => m.document_hash && Boolean(db.chain.anchoredHashes[m.document_hash.toLowerCase()]));
      const dupFlag = matches.length > 0;
      return {
        duplicateDetected: dupFlag,
        verifiedOnChain: hasOnChain,
        matches,
        summary: dupFlag
          ? `Matched ${matches.length} existing invoice record(s) (${matches.map((m) => m.invoice_number).join(', ')})${hasOnChain ? ' — anchored in local offline registry.' : ' — recorded in offline ledger.'}`
          : 'No matching invoice identifier or SHA-256 fingerprint exists in the local offline registry.',
      };
    },

    uploadInvoice: async (formData) => {
      const db = loadDB();
      const actor = requireActor(db);
      const file = formData.get('document');
      const agrRaw = formData.get('agreementId');
      const invoiceNumber = String(formData.get('invoiceNumber') || '').trim();
      const amount = Number(formData.get('amount')) || 0;
      const dueDate = String(formData.get('dueDate') || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
      const autoAnchor = String(formData.get('autoAnchor') || 'false') === 'true';

      if (!invoiceNumber || amount <= 0) {
        throw new Error('Provide a valid invoice number and positive amount.');
      }
      if (db.invoices.some((i) => i.invoice_number.toLowerCase() === invoiceNumber.toLowerCase())) {
        throw new Error(`Duplicate invoice number blocked: ${invoiceNumber} already exists.`);
      }

      let bytes;
      let fileName = `${invoiceNumber}.txt`;
      let mimeType = 'text/plain';
      if (file && typeof file.arrayBuffer === 'function') {
        bytes = new Uint8Array(await file.arrayBuffer());
        fileName = file.name || fileName;
        mimeType = file.type || 'application/octet-stream';
      } else {
        bytes = stringToUtf8Bytes(`Invoice ${invoiceNumber} | Amount: ${amount}`);
      }
      const documentHash = sha256BytesHex(bytes);
      const aid = parseNumericId(agrRaw);
      const agr = db.agreements.find((a) => a.agreement_id === aid) || db.agreements[0];

      const storageKey = `inv-file-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      savePrivateFile(storageKey, {
        name: fileName,
        type: mimeType,
        base64: bytesToBase64(bytes),
      });

      const invId = db.seq.invoice++;
      const item = {
        invoice_id: invId,
        invoice_number: invoiceNumber,
        agreement_id: agr ? agr.agreement_id : 881,
        issuer_name: actor.name,
        buyer_name: agr ? agr.buyer_name : 'HarvestMill Foods Ltd.',
        amount,
        due_date: dueDate,
        status: 'pending',
        document_hash: documentHash,
        blockchain_status: 'not_anchored',
        transaction_hash: null,
        block_number: null,
        contract_address: null,
        chain_id: null,
        storage_key: storageKey,
        original_file_name: fileName,
      };

      let anchor = null;
      let anchored = false;
      let blockchainError = null;
      if (autoAnchor) {
        try {
          anchor = anchorDocumentOnChain(db, {
            entityType: 'invoice',
            entityId: invoiceNumber,
            documentHash,
            actorName: actor.name,
          });
          anchored = true;
          item.blockchain_status = 'confirmed';
          item.transaction_hash = anchor.transactionHash;
          item.block_number = anchor.blockNumber;
          item.contract_address = db.chain.contractAddress;
          item.chain_id = CHAIN_ID;
        } catch (err) {
          blockchainError = err.message;
        }
      }

      db.invoices.unshift(item);
      saveDB(db);
      return {
        item,
        documentHash,
        anchored,
        anchor,
        blockchainStatus: item.blockchain_status,
        blockchainError,
      };
    },

    submitInvoice: (formData) => api.uploadInvoice(formData),

    reviewInvoice: async (id, { decision }) => {
      const db = loadDB();
      const actor = requireActor(db);
      const numId = parseNumericId(id);
      const inv = db.invoices.find((i) => i.invoice_id === numId || i.invoice_number === String(id));
      if (!inv) throw new Error('Invoice not found.');
      const nextStatus = String(decision || 'accepted').toLowerCase();
      inv.status = nextStatus;

      if (nextStatus === 'accepted') {
        if (!db.obligations.some((o) => o.invoice_number === inv.invoice_number)) {
          db.obligations.unshift({
            obligation_id: db.seq.obligation++,
            debtor_name: inv.buyer_name,
            creditor_name: inv.issuer_name,
            amount: inv.amount,
            invoice_number: inv.invoice_number,
            invoice_id: inv.invoice_id,
            status: 'approved',
          });
        }
      }

      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'invoice',
        entityId: inv.invoice_number,
        eventType: nextStatus === 'accepted' ? 'INVOICE_ACCEPTED' : 'INVOICE_DISPUTED',
        actorName: actor.name,
        details: { decision: nextStatus, amount: inv.amount },
      });
      saveDB(db);
      return { item: inv, blockchainEvent };
    },

    downloadInvoiceDocument: async (id) => {
      const db = loadDB();
      const numId = parseNumericId(id);
      const inv = db.invoices.find((i) => i.invoice_id === numId || i.invoice_number === String(id));
      if (!inv) throw new Error('Invoice not found.');
      if (inv.storage_key) {
        const stored = getPrivateFile(inv.storage_key);
        if (stored && stored.base64) {
          return new Blob([base64ToUint8(stored.base64)], { type: stored.type || 'application/octet-stream' });
        }
      }
      const receiptText = [
        'AgriSettleX Offline Verified Invoice Document',
        '==============================================',
        `Invoice Number : ${inv.invoice_number}`,
        `Agreement      : AGR-${inv.agreement_id}`,
        `Issuer         : ${inv.issuer_name}`,
        `Buyer          : ${inv.buyer_name}`,
        `Amount (USD)   : $${Number(inv.amount).toFixed(2)}`,
        `Due Date       : ${inv.due_date || '—'}`,
        `Status         : ${inv.status}`,
        `SHA-256 Hash   : ${inv.document_hash || '—'}`,
        `Chain Status   : ${inv.blockchain_status}`,
        `Tx Hash        : ${inv.transaction_hash || 'Not anchored yet'}`,
        `Block Number   : ${inv.block_number ?? '—'}`,
      ].join('\n');
      return new Blob([receiptText], { type: 'text/plain;charset=utf-8' });
    },

    shipments: async () => {
      const db = loadDB();
      return { items: db.shipments.slice() };
    },

    updateShipmentStatus: async (id, status) => {
      const db = loadDB();
      const actor = requireActor(db);
      const numId = parseNumericId(id);
      const shp = db.shipments.find((s) => s.shipment_id === numId || s.tracking_reference === String(id));
      if (!shp) throw new Error('Shipment not found.');
      shp.status = String(status || '').toLowerCase();
      if (shp.status === 'delivered') {
        const agr = db.agreements.find((a) => a.agreement_id === shp.agreement_id);
        if (agr) agr.delivery_status = 'delivered';
      }
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'shipment',
        entityId: shp.tracking_reference,
        eventType: shp.status === 'delivered' ? 'DELIVERY_CONFIRMED' : 'SHIPMENT_UPDATED',
        actorName: actor.name,
        details: { status: shp.status },
      });
      saveDB(db);
      return { item: shp, blockchainEvent };
    },

    settlementParticipants: async () => {
      const db = loadDB();
      return {
        items: db.users.map((u) => ({
          user_id: u.user_id,
          name: u.name,
          role: u.role,
          address: u.address || '',
        })),
      };
    },

    obligations: async (params = {}) => {
      const db = loadDB();
      const statusFilter = params.status ? String(params.status).trim().toLowerCase() : '';
      const currencyFilter = params.currency ? String(params.currency).trim().toUpperCase() : '';
      const items = db.obligations
        .map((o) => {
          const st = String(o.status || 'pending').toLowerCase();
          const debtor = db.users.find((u) => u.name === o.debtor_name || Number(u.user_id) === Number(o.debtor_id));
          const creditor = db.users.find((u) => u.name === o.creditor_name || Number(u.user_id) === Number(o.creditor_id));
          return {
            ...o,
            debtor_id: o.debtor_id || debtor?.user_id || 0,
            debtor_role: o.debtor_role || debtor?.role || '',
            creditor_id: o.creditor_id || creditor?.user_id || 0,
            creditor_role: o.creditor_role || creditor?.role || '',
            currency: String(o.currency || 'INR').toUpperCase(),
            obligation_type: o.obligation_type || 'invoice_payable',
            reference_code: o.reference_code || o.invoice_number || `OBL-${o.obligation_id}`,
            verified: typeof o.verified === 'boolean' ? o.verified : ['verified', 'approved', 'reserved', 'settled', 'completed'].includes(st),
            is_settled: Boolean(o.is_settled || st === 'settled' || st === 'completed'),
            reserved_batch_id: o.reserved_batch_id != null ? Number(o.reserved_batch_id) : null,
            is_reserved: Boolean(o.reserved_batch_id != null || st === 'reserved'),
          };
        })
        .filter((o) => (!statusFilter || String(o.status || '').toLowerCase() === statusFilter))
        .filter((o) => (!currencyFilter || o.currency === currencyFilter));
      return { items };
    },

    createObligation: async (payload = {}) => {
      const db = loadDB();
      const actor = requireActor(db);
      const debtorId = Number(payload.debtorId);
      const creditorId = Number(payload.creditorId);
      const amount = Number(payload.amount);
      const currency = String(payload.currency || 'INR').trim().toUpperCase();
      const obligationType = String(payload.obligationType || 'invoice_payable').trim().toLowerCase();
      const referenceCode = payload.referenceCode ? String(payload.referenceCode).trim() : '';
      const dueDate = payload.dueDate ? String(payload.dueDate).trim() : '';
      const notes = payload.notes ? String(payload.notes).trim() : '';
      if (!Number.isInteger(debtorId) || !Number.isInteger(creditorId) || debtorId === creditorId) {
        throw new Error('Select two distinct participants.');
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error('Amount must be a positive number.');
      }
      const debtor = db.users.find((u) => Number(u.user_id) === debtorId);
      const creditor = db.users.find((u) => Number(u.user_id) === creditorId);
      if (!debtor || !creditor) throw new Error('Selected participant does not exist.');
      const isPrivileged = ['admin', 'financier'].includes(actor.role);
      if (!isPrivileged && Number(actor.user_id) !== debtorId && Number(actor.user_id) !== creditorId) {
        throw new Error('You can only create obligations where you are the debtor or creditor.');
      }
      const dup = db.obligations.some((o) => {
        const st = String(o.status || '').toLowerCase();
        if (o.is_settled || ['settled', 'rejected', 'cancelled', 'completed'].includes(st)) return false;
        const sameParties = Number(o.debtor_id) === debtorId && Number(o.creditor_id) === creditorId;
        const sameAmt = Math.round(Number(o.amount) * 100) === Math.round(amount * 100);
        const sameType = (o.obligation_type || 'invoice_payable') === obligationType;
        const sameRef = referenceCode && o.reference_code && String(o.reference_code).toLowerCase() === referenceCode.toLowerCase();
        const sameDue = !referenceCode && String(o.due_date || '') === dueDate;
        return sameParties && sameAmt && sameType && (sameRef || sameDue);
      });
      if (dup) throw new Error('A matching active obligation already exists.');
      const isVerified = isPrivileged && (payload.autoVerify === true || payload.verified === true);
      const oid = (db.seq.obligation = (db.seq.obligation || db.obligations.length + 1) + 1);
      const item = {
        obligation_id: oid,
        invoice_id: null,
        invoice_number: null,
        debtor_id: debtorId,
        debtor_name: debtor.name,
        debtor_role: debtor.role,
        creditor_id: creditorId,
        creditor_name: creditor.name,
        creditor_role: creditor.role,
        amount: Math.round(amount * 100) / 100,
        currency,
        obligation_type: obligationType,
        reference_code: referenceCode || `OBL-${String(oid).padStart(3, '0')}`,
        notes: notes || null,
        due_date: dueDate || null,
        status: isVerified ? 'verified' : 'pending',
        verified: isVerified,
        is_settled: false,
        reserved_batch_id: null,
        is_reserved: false,
        created_by: actor.user_id,
        created_at: new Date().toISOString(),
      };
      db.obligations.unshift(item);
      saveDB(db);
      return {
        item,
        notice: isVerified
          ? 'Obligation saved and verified for circular netting (offline local storage).'
          : 'Obligation saved as pending verification (offline local storage).',
      };
    },

    verifyObligation: async (id) => {
      const db = loadDB();
      const actor = requireActor(db);
      if (!['admin', 'financier'].includes(actor.role)) {
        throw new Error('Only Admin or Financier roles can verify obligations.');
      }
      const oid = parseNumericId(id);
      const obl = db.obligations.find((o) => Number(o.obligation_id) === oid);
      if (!obl) throw new Error('Financial obligation not found.');
      if (obl.is_settled || String(obl.status).toLowerCase() === 'settled') {
        throw new Error('Settled obligations cannot be re-verified.');
      }
      if (obl.reserved_batch_id != null || String(obl.status).toLowerCase() === 'reserved') {
        throw new Error('Reserved obligations cannot be modified.');
      }
      obl.status = 'verified';
      obl.verified = true;
      saveDB(db);
      return { item: obl, notice: `Obligation OBL-${oid} verified for circular netting.` };
    },

    calculateNetting: async (payload = {}) => {
      const db = loadDB();
      const currency = String(payload.currency || 'INR').trim().toUpperCase();
      const balances = new Map();
      const edgeMap = new Map();
      const includedObligationIds = [];
      let grossPaise = 0;
      let excludedUnverifiedCount = 0;
      let excludedSettledCount = 0;
      let excludedReservedCount = 0;
      let excludedDisputedCount = 0;

      db.obligations.forEach((o) => {
        if (String(o.currency || 'INR').toUpperCase() !== currency) return;
        const st = String(o.status || 'pending').toLowerCase();
        const isSettled = Boolean(o.is_settled || st === 'settled' || st === 'completed');
        const isDisputed = st === 'disputed' || st === 'rejected' || st === 'cancelled';
        const isReserved = Boolean(o.reserved_batch_id != null || st === 'reserved');
        const isVerified = typeof o.verified === 'boolean' ? o.verified : ['verified', 'approved', 'confirmed', 'accepted'].includes(st);
        if (isSettled) { excludedSettledCount += 1; return; }
        if (isDisputed) { excludedDisputedCount += 1; return; }
        if (isReserved) { excludedReservedCount += 1; return; }
        if (!isVerified) { excludedUnverifiedCount += 1; return; }
        const amt = Math.round(Number(o.amount || 0) * 100);
        if (amt <= 0) return;
        const from = Number(o.debtor_id || 0) || o.debtor_name;
        const to = Number(o.creditor_id || 0) || o.creditor_name;
        grossPaise += amt;
        includedObligationIds.push(o.obligation_id);
        balances.set(from, (balances.get(from) || 0) - amt);
        balances.set(to, (balances.get(to) || 0) + amt);
        const key = `${from}::${to}`;
        const existing = edgeMap.get(key);
        if (existing) existing.amount += amt;
        else edgeMap.set(key, { from, to, fromName: o.debtor_name, toName: o.creditor_name, amount: amt });
      });

      const debtors = [];
      const creditors = [];
      const participantNetPositions = [];
      balances.forEach((net, pid) => {
        const u = db.users.find((x) => Number(x.user_id) === Number(pid) || x.name === pid);
        participantNetPositions.push({
          participantId: pid,
          participantName: u?.name || String(pid),
          participantRole: u?.role || '',
          netAmount: (net / 100).toFixed(2),
        });
        if (net < 0) debtors.push({ id: pid, name: u?.name || String(pid), amt: -net });
        if (net > 0) creditors.push({ id: pid, name: u?.name || String(pid), amt: net });
      });
      debtors.sort((a, b) => b.amt - a.amt);
      creditors.sort((a, b) => b.amt - a.amt);
      const transfers = [];
      let i = 0; let j = 0;
      while (i < debtors.length && j < creditors.length) {
        const pay = Math.min(debtors[i].amt, creditors[j].amt);
        if (pay > 0) {
          transfers.push({
            from: debtors[i].id,
            fromName: debtors[i].name,
            to: creditors[j].id,
            toName: creditors[j].name,
            amount: (pay / 100).toFixed(2),
          });
        }
        debtors[i].amt -= pay;
        creditors[j].amt -= pay;
        if (debtors[i].amt <= 0) i += 1;
        if (creditors[j].amt <= 0) j += 1;
      }
      const netPaise = transfers.reduce((s, t) => s + Math.round(Number(t.amount) * 100), 0);
      const savingsPaise = Math.max(0, grossPaise - netPaise);
      const savingsPercent = grossPaise > 0 ? Math.round((savingsPaise / grossPaise) * 10000) / 100 : 0;
      return {
        currency,
        grossAmount: (grossPaise / 100).toFixed(2),
        netAmount: (netPaise / 100).toFixed(2),
        netTotal: (netPaise / 100).toFixed(2),
        savingsAmount: (savingsPaise / 100).toFixed(2),
        savingsPercent,
        netTransferCount: transfers.length,
        cyclesCancelled: grossPaise > netPaise ? 1 : 0,
        transfers,
        participantNetPositions,
        includedObligationIds,
        includedCount: includedObligationIds.length,
        excludedUnverifiedCount,
        excludedSettledCount,
        excludedReservedCount,
        excludedDisputedCount,
        notice: 'Offline circular netting calculation over verified, unsettled, unreserved obligations. No real funds transferred.',
      };
    },

    settlementBatches: async () => {
      const db = loadDB();
      return { items: db.settlementBatches.slice() };
    },

    createSettlementBatch: async (payload = {}) => {
      const db = loadDB();
      const actor = requireActor(db);
      if (!['admin', 'financier'].includes(actor.role)) {
        throw new Error('Only Admin or Financier roles can create settlement batches.');
      }
      const calc = await window.AgriSettleXAPI.calculateNetting(payload);
      if (!calc.includedObligationIds.length) {
        throw new Error('No eligible verified, unreserved obligations available for a settlement batch.');
      }
      const bid = (db.seq.batch = (db.seq.batch || db.settlementBatches.length + 1) + 1);
      const batch = {
        batch_id: bid,
        created_by: actor.user_id,
        creator_name: actor.name,
        total_amount: Number(calc.netAmount),
        gross_amount: Number(calc.grossAmount),
        savings_amount: Number(calc.savingsAmount),
        currency: calc.currency,
        transfer_count: calc.netTransferCount,
        participants_summary: calc.participantNetPositions.map((p) => p.participantName).join(', '),
        included_obligation_ids: calc.includedObligationIds,
        net_transfers: calc.transfers,
        status: 'proposed',
        created_at: new Date().toISOString(),
      };
      db.settlementBatches.unshift(batch);
      db.obligations.forEach((o) => {
        if (calc.includedObligationIds.includes(o.obligation_id)) {
          o.reserved_batch_id = bid;
          o.status = 'reserved';
        }
      });
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'settlement_batch',
        entityId: `SET-${bid}`,
        eventType: 'SETTLEMENT_BATCH_CREATED',
        actorName: actor.name,
        details: { grossAmount: calc.grossAmount, netAmount: calc.netAmount },
      });
      saveDB(db);
      return {
        item: batch,
        calculation: calc,
        reservedObligationIds: calc.includedObligationIds,
        notice: `Settlement batch SET-${bid} created (offline demo record; no real funds moved).`,
        blockchainEvent,
      };
    },

    approveSettlementBatch: async (id) => {
      const db = loadDB();
      const actor = requireActor(db);
      const bid = parseNumericId(id);
      const batch = db.settlementBatches.find((b) => b.batch_id === bid);
      if (!batch) throw new Error('Settlement batch not found.');
      batch.status = 'approved';
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'settlement_batch',
        entityId: `SET-${batch.batch_id}`,
        eventType: 'SETTLEMENT_APPROVED',
        actorName: actor.name,
        details: { totalAmount: batch.total_amount },
      });
      saveDB(db);
      return {
        item: batch,
        notice: `Settlement batch SET-${batch.batch_id} approved (offline demo record; no real funds moved).`,
        blockchainEvent,
      };
    },

    completeSettlementBatch: async (id) => {
      const db = loadDB();
      const actor = requireActor(db);
      const bid = parseNumericId(id);
      const batch = db.settlementBatches.find((b) => b.batch_id === bid);
      if (!batch) throw new Error('Settlement batch not found.');
      batch.status = 'completed';
      db.obligations.forEach((o) => {
        if (Number(o.reserved_batch_id) === bid) {
          o.status = 'settled';
          o.is_settled = true;
        }
      });
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'settlement_batch',
        entityId: `SET-${batch.batch_id}`,
        eventType: 'SETTLEMENT_COMPLETED',
        actorName: actor.name,
        details: { totalAmount: batch.total_amount },
      });
      saveDB(db);
      return {
        item: batch,
        notice: `Settlement batch SET-${batch.batch_id} completed (offline demo record; no real funds moved).`,
        blockchainEvent,
      };
    },

    adminParticipants: async () => {
      const db = loadDB();
      return { items: db.users.map(publicUser) };
    },

    disputes: async () => {
      const db = loadDB();
      return { items: db.disputes.slice() };
    },

    createDispute: async ({ entityType, entityId, category, description }) => {
      const db = loadDB();
      const actor = requireActor(db);
      const did = db.seq.dispute++;
      const item = {
        dispute_id: did,
        dispute_code: `DSP-${100 + did}`,
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
        category: category || 'Dispute Update',
        entity_type: entityType || 'invoice',
        entity_id: String(entityId || ''),
        description: String(description || '').trim(),
        resolution: null,
        status: 'open',
      };
      db.disputes.unshift(item);
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'dispute',
        entityId: item.dispute_code,
        eventType: 'DISPUTE_RAISED',
        actorName: actor.name,
        details: { ref: `${item.entity_type}:${item.entity_id}` },
      });
      saveDB(db);
      return { item, blockchainEvent };
    },

    resolveDispute: async (id, resolution) => {
      const db = loadDB();
      const actor = requireActor(db);
      const did = parseNumericId(id);
      const dsp = db.disputes.find((d) => d.dispute_id === did);
      if (!dsp) throw new Error('Dispute not found.');
      dsp.status = 'resolved';
      dsp.resolution = String(resolution || 'Resolved by administrator');
      const blockchainEvent = appendWorkflowEvent(db, {
        entityType: 'dispute',
        entityId: dsp.dispute_code,
        eventType: 'DISPUTE_RESOLVED',
        actorName: actor.name,
        details: { resolution: dsp.resolution },
      });
      saveDB(db);
      return { item: dsp, blockchainEvent };
    },

    blockchainStatus: async () => {
      const db = loadDB();
      const confirmed = db.chain.events.filter((e) => e.status === 'confirmed').length;
      const anchored = db.chain.events.filter((e) => e.record_type === 'anchor' && e.status === 'confirmed').length;
      return {
        isLocalDemo: true,
        network: 'Hardhat Local EVM (Offline Browser Ledger)',
        chainId: CHAIN_ID,
        rpcConnected: true,
        contractDeployed: true,
        operatorAuthorized: true,
        contractAddress: db.chain.contractAddress,
        operatorAddress: db.chain.operatorAddress,
        deployTxHash: db.chain.deployTxHash,
        latestBlock: db.chain.blockNumber,
        onChainRecordCount: db.chain.events.length,
        explorer: null,
        statusMessage: 'Standalone Offline Mode · Simulated Local EVM Registry persisted in browser localStorage.',
        persistenceSummary: 'Records and SHA-256 proofs persist locally in this browser (no external server or blockchain calls).',
        metrics: {
          totalAnchoredDocuments: anchored,
          confirmedCount: confirmed,
          pendingCount: 0,
          failedCount: 0,
          unanchoredDocumentsCount: db.invoices.filter((i) => !i.transaction_hash).length,
        },
      };
    },

    blockchainEvents: async () => {
      const db = loadDB();
      return { items: db.chain.events.slice() };
    },

    blockchainReceipt: async (txHash) => {
      const db = loadDB();
      const receipt = db.chain.receipts[String(txHash || '').trim()];
      if (!receipt) {
        throw new Error('Transaction receipt not found in local offline EVM session.');
      }
      return { receipt };
    },

    anchorDocument: async ({ entityType, entityId, documentHash }) => {
      const db = loadDB();
      const actor = requireActor(db);
      const anchor = anchorDocumentOnChain(db, { entityType, entityId, documentHash, actorName: actor.name });
      const inv = db.invoices.find(
        (i) => i.invoice_number === String(entityId) || (i.document_hash && i.document_hash.toLowerCase() === String(documentHash || '').toLowerCase())
      );
      if (inv) {
        inv.blockchain_status = 'confirmed';
        inv.transaction_hash = anchor.transactionHash;
        inv.block_number = anchor.blockNumber;
        inv.contract_address = db.chain.contractAddress;
        inv.chain_id = CHAIN_ID;
      }
      saveDB(db);
      return { anchor };
    },

    recordBlockchainEvent: async ({ entityType, entityId, eventType, details }) => {
      const db = loadDB();
      const actor = requireActor(db);
      const ev = appendWorkflowEvent(db, {
        entityType: entityType || 'agreement',
        entityId: entityId || 'AGR-881',
        eventType: eventType || 'WORKFLOW_EVENT',
        actorName: actor.name,
        details: details || {},
      });
      saveDB(db);
      return { event: ev };
    },

    verifyBlockchainDocument: async (hash) => {
      const db = loadDB();
      const h = String(hash || '').toLowerCase();
      const evId = db.chain.anchoredHashes[h];
      const anchor = evId
        ? db.chain.events.find((e) => e.event_id === evId)
        : db.chain.events.find((e) => e.record_type === 'anchor' && e.fingerprint.toLowerCase() === h) || null;
      const inDb = db.invoices.some((i) => i.document_hash && i.document_hash.toLowerCase() === h) || Boolean(anchor);
      const hasReceipt = Boolean(anchor && anchor.transaction_hash && db.chain.receipts[anchor.transaction_hash]);
      return {
        verifiedOnChain: Boolean(evId),
        recordedInDatabase: inDb,
        historicalReceiptAvailable: hasReceipt,
        anchor,
      };
    },

    verifyBlockchainEvent: async (hash) => {
      const db = loadDB();
      const h = String(hash || '').toLowerCase();
      const evId = db.chain.workflowEventHashes[h];
      const event = evId
        ? db.chain.events.find((e) => e.event_id === evId)
        : db.chain.events.find((e) => e.record_type === 'workflow_event' && e.fingerprint.toLowerCase() === h) || null;
      const hasReceipt = Boolean(event && event.transaction_hash && db.chain.receipts[event.transaction_hash]);
      return {
        verifiedOnChain: Boolean(evId),
        recordedInDatabase: Boolean(event),
        historicalReceiptAvailable: hasReceipt,
        event,
      };
    },
  };

  /* Persist contact form submissions offline as well */
  window.addEventListener('DOMContentLoaded', () => {
    const contactForm = document.getElementById('contact-form');
    if (contactForm) {
      contactForm.addEventListener('submit', () => {
        const name = (document.getElementById('contact-name')?.value || '').trim();
        const email = (document.getElementById('contact-email')?.value || '').trim();
        const message = (document.getElementById('contact-message')?.value || '').trim();
        if (name && email && message) {
          try {
            const raw = safeGet(CONTACT_KEY);
            const list = raw ? JSON.parse(raw) : [];
            list.unshift({ name, email, message, createdAt: new Date().toISOString() });
            safeSet(CONTACT_KEY, JSON.stringify(list));
          } catch {
            /* ignore */
          }
        }
      }, true);
    }
  });

  /* Offline Google Sign-In shim (zero external Firebase / OAuth network calls) */
  window.AgriSettleXFirebaseAuth = {
    signInWithGooglePopup: async () => {
      const roleSelect = document.getElementById('signin-role');
      const role = (roleSelect && roleSelect.value) || 'farmer';
      return `offline-google:${role}`;
    },
  };

  window.AgriSettleXAPI = api;
})();
