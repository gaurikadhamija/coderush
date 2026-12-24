# AgriSettleX Backend Architecture

## 1. Architecture mapped to the project report

The backend follows the five layers in the AgriSettleX report:

1. **Presentation:** existing role-based HTML/CSS/JavaScript dashboards.
2. **Application:** Express REST API, authentication, RBAC and workflow services.
3. **Data/document:** PostgreSQL relational data plus private off-chain document storage.
4. **Blockchain:** Solidity registry on Polygon Amoy for document hashes and selected event attestations.
5. **External integrations:** Open-Meteo weather feed; future QR, notifications and authorised payment integrations.

## 2. Role permissions

| Role | Main permitted operations |
|---|---|
| Farmer | Create crop listings, submit invoices, request passport sharing, raise claims/disputes |
| Buyer | Create purchase agreements, create shipments, review invoices, participate in settlement approvals |
| Transporter | Record assigned shipment milestones |
| Warehouse | Record custody/receipt and quality assessment |
| Financier | Review accepted unpaid invoices and view consented passport credentials |
| Insurer | Create prototype policy records and review submitted claims |
| Administrator | Participant oversight, obligation verification, settlement batch orchestration, audit view |

The API checks role permissions server-side. Hiding a UI control is not an access-control mechanism.

## 3. Main data relationships

- A user can belong to an organisation through `organisation_members`.
- A farmer creates many `crop_listings`.
- A listing can be referenced by one or more `purchase_agreements`.
- An agreement links a farmer, buyer, crop listing, shipments and invoices.
- A shipment has chronological `shipment_events` and `quality_assessments`.
- An invoice can have multiple `invoice_reviews` and financing review records.
- Verified `financial_obligations` feed the netting engine.
- A `settlement_batch` contains net transfers, approvals and source-obligation links.
- A farmer owns `farmer_credentials` and controls `passport_consents`.
- Weather observations/alerts can be linked to crop listings and agreements.
- Disputes hold chronological evidence references.
- `blockchain_anchors` and `blockchain_workflow_events` retain network references; `audit_logs` retain application-level activity.

## 4. REST API

Base path: `/api/v1`. All routes other than registration/login and `/health` require `Authorization: Bearer <JWT>`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Register participant |
| POST | `/auth/login` | Authenticate and issue JWT |
| GET | `/auth/me` | Current participant |
| GET, POST | `/listings` | Browse/create crop listings |
| GET, POST | `/agreements` | Browse/create purchase agreements |
| POST | `/agreements/:id/accept` | Record agreement acceptance |
| GET, POST | `/shipments` | Browse/create shipments |
| POST | `/shipments/:id/events` | Add dispatch/transit/custody event |
| POST | `/shipments/:id/confirm-delivery` | Record delivery quantity |
| GET | `/shipments/qr/:token` | Permission-controlled QR shipment summary |
| POST, GET | `/quality/shipments/:shipmentId/assessments` | Add/read quality assessments |
| GET, POST | `/invoices` | Browse/submit invoice document |
| POST | `/invoices/:id/review` | Buyer accepts/rejects/disputes invoice |
| POST | `/invoices/:id/financing-review` | Financier records indicative review |
| POST, DELETE | `/invoices/:id/share-financing` | Farmer grants/revokes invoice review consent |
| GET | `/invoices/:id/document` | Permission-controlled private invoice download |
| GET, POST | `/settlements/obligations` | Browse/create obligations |
| POST | `/settlements/obligations/:id/verify` | Admin verifies obligation |
| POST | `/settlements/calculate` | Calculate net positions (admin) |
| GET, POST | `/settlements/batches` | List/create settlement batch (create: admin) |
| POST | `/settlements/batches/:id/approve` | Participant approval/rejection |
| POST | `/settlements/batches/:id/complete` | Admin marks fully approved demo batch complete |
| GET | `/passport/:farmerId` | Read self/consented financial passport |
| POST | `/passport/credentials` | Admin records a verified passport credential |
| POST | `/passport/consents` | Farmer grants scoped access |
| DELETE | `/passport/consents/:id` | Farmer revokes access |
| GET | `/weather/forecast` | Open-Meteo current/three-day indicators |
| GET, POST | `/disputes` | List/create disputes |
| POST | `/disputes/:id/evidence` | Append evidence reference |
| POST | `/disputes/:id/resolve` | Admin records resolution |
| GET, POST | `/insurance/policies` | List/create prototype policy record |
| GET | `/insurance/claims` | List claims |
| POST | `/insurance/policies/:id/activate` | Insurer activates a prototype policy record |
| POST | `/insurance/policies/:id/claims` | Farmer submits claim evidence |
| POST | `/insurance/claims/:id/review` | Insurer records review state |
| POST | `/blockchain/anchor` | Anchor a SHA-256 document fingerprint |
| POST | `/blockchain/events` | Record selected workflow event hash |
| GET | `/blockchain/verify/:hash` | Verify document hash on chain |
| GET | `/admin/overview` | Platform-level metrics |
| GET | `/admin/audit-logs` | Recent audit log entries |

## 5. Blockchain design

The Solidity registry stores a 32-byte fingerprint, entity type/identifier and selected workflow event references. Hardhat configuration and a Polygon Amoy deployment script are included under `server/`. It does not store a PDF, farmer name, phone number, bank account, invoice body or other private content.

Recommended flow:
1. Upload document to private off-chain storage.
2. Backend computes SHA-256 over the file bytes.
3. Store document metadata, storage key and hash in PostgreSQL.
4. Compile with `npm run chain:compile`, deploy with `npm run chain:deploy`, configure the resulting contract address, and authorise the backend wallet with `npm run chain:authorize-operator`.
5. An authorised operator anchors the hash to Polygon Amoy.
6. Store transaction hash, block number and contract reference in SQL.
7. Verification recomputes the document hash and checks the on-chain record.

A hash only demonstrates that the presented bytes match the registered fingerprint. It does not prove that a delivery, quality result or document statement is truthful. Those facts still need authorised attestations and trusted evidence.

## 6. SQL implementation

The schema is in `server/sql/schema.sql`. It uses UUID primary keys, foreign keys, unique invoice identifiers per seller, indexed status/timeline columns, constrained workflow states and JSONB for flexible terms/evidence metadata.

Amounts are stored as `NUMERIC`, never floating point. The settlement service converts amounts to integer paise during netting to avoid binary floating-point errors. Currency is stored explicitly (default INR).

## 7. Next integration work

1. Provision PostgreSQL and apply `schema.sql`.
2. Create participant accounts and organisation memberships.
3. Deploy `AgriSettleXRegistry.sol` to Polygon Amoy and configure the operator.
4. Bind workspace views to the API client rather than `createInitialState()` demo data.
5. Replace local file storage with private object storage and add malware scanning.
6. Add audit middleware to every write route and notification delivery.
7. Add integration tests for permission boundaries, invoice duplication, state transitions and settlement approvals.
8. Only integrate real payments, lending or insurance through appropriately authorised partners.
