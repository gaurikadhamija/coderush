# AgriSettleX blockchain integration (Polygon Amoy)

The application stores document fingerprints and workflow-event fingerprints on the Polygon Amoy testnet. Invoice files, personal data, bank details and commercial document contents remain in the private application database/storage.

## 1. Configure

Copy `.env.example` to `.env`, configure the database and JWT settings, then set:

- `POLYGON_AMOY_RPC_URL` — Polygon Amoy JSON-RPC endpoint
- `POLYGON_AMOY_CHAIN_ID=80002`
- `DEPLOYER_PRIVATE_KEY` — temporary/testnet deployer wallet key
- `BLOCKCHAIN_PRIVATE_KEY` — backend operator wallet key (can be the deployer during a demo)
- `AGRISETTLEX_CONTRACT_ADDRESS` — set after deployment

Fund the test wallet with Polygon Amoy test POL. Never use a mainnet wallet or commit `.env`.

## 2. Create the database tables

From `server/` run:

```bash
npm run db:blockchain-migrate
```

The same `CREATE TABLE IF NOT EXISTS` statements are included at the end of `sql/agrisettlex_db.sql` for fresh database imports.

## 3. Compile and deploy

```bash
npm run chain:compile
npm run chain:deploy
```

Copy the printed contract address into `AGRISETTLEX_CONTRACT_ADDRESS` in `.env`, then restart the API.

The deployer is automatically registered as the contract owner/operator. If you use a different backend wallet, authorize it:

```bash
BLOCKCHAIN_OPERATOR_ADDRESS=0xYourBackendWalletAddress npm run chain:authorize-operator -- --network polygonAmoy
```

The script reads `BLOCKCHAIN_OPERATOR_ADDRESS` from `.env`; set it there before running.

## 4. API

All endpoints require a valid AgriSettleX bearer token.

- `GET /api/v1/blockchain/status` — chain and contract configuration
- `GET /api/v1/blockchain/events` — recent ledger events visible to the actor (admins can view all)
- `POST /api/v1/blockchain/anchor` — anchor `{ "entityType":"invoice", "entityId":"123", "documentHash":"0x<64 hex chars>" }`
- `POST /api/v1/blockchain/events` — record `{ "entityType":"agreement", "entityId":"123", "eventType":"AGREEMENT_ACCEPTED", "details":{} }`; the API creates the canonical SHA-256 fingerprint
- `GET /api/v1/blockchain/verify/:hash` — verify a document fingerprint
- `GET /api/v1/blockchain/verify-event/:hash` — verify a workflow-event fingerprint

Successful write requests wait for two block confirmations before returning and persist the transaction metadata in MariaDB. If the RPC, contract, wallet or operator permissions are not configured, write requests return a clear service error rather than silently pretending that an event was anchored.

## Security and prototype limitations

- Only hashes and references are sent to the chain; never send document contents or personal information.
- A hash proves that bytes match a previously registered fingerprint. It does not prove that a document's claims are true.
- The backend operator wallet signs writes. This version does not yet use MetaMask as an end-user transaction signer.
- The settlement workflow remains a prototype record/approval flow; it does not transfer funds or provide regulated lending/payment services.
