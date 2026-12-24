-- AgriSettleX PostgreSQL schema. Run with: npm run db:migrate
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN CREATE TYPE participant_role AS ENUM ('farmer','buyer','transporter','warehouse','financier','insurer','admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE record_status AS ENUM ('draft','pending','approved','rejected','active','completed','disputed','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE invoice_status AS ENUM ('draft','submitted','accepted','rejected','disputed','financed','partially_paid','paid','overdue');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE settlement_status AS ENUM ('proposed','awaiting_approval','approved','submitted','completed','rejected','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(140) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role participant_role NOT NULL,
  phone VARCHAR(30),
  preferred_language VARCHAR(12) NOT NULL DEFAULT 'en',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  email_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(180) NOT NULL,
  organisation_type VARCHAR(40) NOT NULL,
  registration_number VARCHAR(100),
  address JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS organisation_members (
  organisation_id UUID REFERENCES organisations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  member_role participant_role NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(organisation_id,user_id)
);

CREATE TABLE IF NOT EXISTS crop_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_code VARCHAR(40) NOT NULL UNIQUE,
  farmer_org_id UUID REFERENCES organisations(id),
  farmer_user_id UUID NOT NULL REFERENCES users(id),
  crop_name VARCHAR(120) NOT NULL,
  variety VARCHAR(120),
  quantity NUMERIC(14,3) NOT NULL CHECK(quantity > 0),
  unit VARCHAR(12) NOT NULL DEFAULT 'quintal',
  grade VARCHAR(80),
  moisture_percent NUMERIC(5,2) CHECK(moisture_percent BETWEEN 0 AND 100),
  location JSONB NOT NULL DEFAULT '{}'::jsonb,
  expected_price_per_unit NUMERIC(16,2) CHECK(expected_price_per_unit >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  harvest_date DATE,
  available_until DATE,
  status record_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_crop_listings_status_crop ON crop_listings(status,crop_name);
CREATE INDEX IF NOT EXISTS idx_crop_listings_farmer ON crop_listings(farmer_user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS purchase_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agreement_code VARCHAR(40) NOT NULL UNIQUE,
  listing_id UUID REFERENCES crop_listings(id),
  farmer_user_id UUID NOT NULL REFERENCES users(id),
  buyer_user_id UUID NOT NULL REFERENCES users(id),
  quantity NUMERIC(14,3) NOT NULL CHECK(quantity > 0),
  unit VARCHAR(12) NOT NULL,
  unit_price NUMERIC(16,2) NOT NULL CHECK(unit_price >= 0),
  total_amount NUMERIC(18,2) NOT NULL CHECK(total_amount >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  quality_terms JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_terms JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment_due_date DATE,
  document_storage_key TEXT,
  document_sha256 CHAR(66),
  blockchain_tx_hash VARCHAR(80),
  status record_status NOT NULL DEFAULT 'pending',
  accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK(farmer_user_id <> buyer_user_id)
);
CREATE INDEX IF NOT EXISTS idx_agreements_parties ON purchase_agreements(farmer_user_id,buyer_user_id,status);

CREATE TABLE IF NOT EXISTS agreement_acceptances (
  agreement_id UUID NOT NULL REFERENCES purchase_agreements(id) ON DELETE CASCADE,
  participant_user_id UUID NOT NULL REFERENCES users(id),
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(agreement_id,participant_user_id)
);

CREATE TABLE IF NOT EXISTS shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_code VARCHAR(40) NOT NULL UNIQUE,
  agreement_id UUID NOT NULL REFERENCES purchase_agreements(id),
  transporter_user_id UUID REFERENCES users(id),
  warehouse_user_id UUID REFERENCES users(id),
  dispatch_location JSONB NOT NULL DEFAULT '{}'::jsonb,
  destination JSONB NOT NULL DEFAULT '{}'::jsonb,
  dispatched_quantity NUMERIC(14,3) NOT NULL CHECK(dispatched_quantity > 0),
  received_quantity NUMERIC(14,3) CHECK(received_quantity >= 0),
  vehicle_reference VARCHAR(80),
  qr_token UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  status record_status NOT NULL DEFAULT 'pending',
  dispatched_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS shipment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  actor_user_id UUID NOT NULL REFERENCES users(id),
  event_type VARCHAR(50) NOT NULL,
  notes TEXT,
  location JSONB,
  evidence_storage_key TEXT,
  evidence_sha256 CHAR(66),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shipment_events_timeline ON shipment_events(shipment_id,occurred_at);

CREATE TABLE IF NOT EXISTS quality_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES shipments(id),
  assessor_user_id UUID NOT NULL REFERENCES users(id),
  grade VARCHAR(80),
  moisture_percent NUMERIC(5,2),
  accepted_quantity NUMERIC(14,3),
  deductions JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  report_storage_key TEXT,
  report_sha256 CHAR(66),
  status record_status NOT NULL DEFAULT 'pending',
  assessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number VARCHAR(80) NOT NULL,
  seller_user_id UUID NOT NULL REFERENCES users(id),
  buyer_user_id UUID NOT NULL REFERENCES users(id),
  agreement_id UUID REFERENCES purchase_agreements(id),
  shipment_id UUID REFERENCES shipments(id),
  amount NUMERIC(18,2) NOT NULL CHECK(amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  storage_key TEXT,
  original_file_name TEXT,
  sha256 CHAR(66) NOT NULL,
  status invoice_status NOT NULL DEFAULT 'submitted',
  accepted_at TIMESTAMPTZ,
  blockchain_tx_hash VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(seller_user_id,invoice_number)
);
CREATE INDEX IF NOT EXISTS idx_invoices_review ON invoices(status,due_date);
CREATE INDEX IF NOT EXISTS idx_invoices_hash ON invoices(sha256);
CREATE TABLE IF NOT EXISTS invoice_financing_consents (
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  farmer_user_id UUID NOT NULL REFERENCES users(id),
  financier_user_id UUID NOT NULL REFERENCES users(id),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  PRIMARY KEY(invoice_id,financier_user_id)
);

CREATE TABLE IF NOT EXISTS invoice_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id),
  reviewer_user_id UUID NOT NULL REFERENCES users(id),
  decision VARCHAR(20) NOT NULL CHECK(decision IN ('accepted','rejected','disputed')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS invoice_financing_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id),
  financier_user_id UUID NOT NULL REFERENCES users(id),
  requested_amount NUMERIC(18,2) NOT NULL CHECK(requested_amount > 0),
  indicative_rate NUMERIC(6,3),
  offered_amount NUMERIC(18,2),
  conditions JSONB NOT NULL DEFAULT '{}'::jsonb,
  decision VARCHAR(24) NOT NULL DEFAULT 'under_review',
  maturity_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_financing_invoice ON invoice_financing_reviews(invoice_id);

CREATE TABLE IF NOT EXISTS financial_obligations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  obligation_code VARCHAR(40) NOT NULL UNIQUE,
  debtor_user_id UUID NOT NULL REFERENCES users(id),
  creditor_user_id UUID NOT NULL REFERENCES users(id),
  source_type VARCHAR(24) NOT NULL,
  source_id UUID,
  amount NUMERIC(18,2) NOT NULL CHECK(amount > 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  due_date DATE,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_settled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK(debtor_user_id <> creditor_user_id)
);
CREATE INDEX IF NOT EXISTS idx_obligations_open ON financial_obligations(currency,is_settled,verified);

CREATE TABLE IF NOT EXISTS settlement_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code VARCHAR(40) NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES users(id),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  gross_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  net_transfer_count INTEGER NOT NULL DEFAULT 0,
  calculation JSONB NOT NULL,
  status settlement_status NOT NULL DEFAULT 'proposed',
  blockchain_tx_hash VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);
ALTER TABLE financial_obligations ADD COLUMN IF NOT EXISTS reserved_batch_id UUID REFERENCES settlement_batches(id);
CREATE INDEX IF NOT EXISTS idx_obligations_reserved ON financial_obligations(reserved_batch_id);

CREATE TABLE IF NOT EXISTS settlement_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES settlement_batches(id) ON DELETE CASCADE,
  debtor_user_id UUID NOT NULL REFERENCES users(id),
  creditor_user_id UUID NOT NULL REFERENCES users(id),
  amount NUMERIC(18,2) NOT NULL CHECK(amount > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'proposed'
);
CREATE TABLE IF NOT EXISTS settlement_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES settlement_batches(id) ON DELETE CASCADE,
  approver_user_id UUID NOT NULL REFERENCES users(id),
  decision VARCHAR(16) NOT NULL CHECK(decision IN ('approved','rejected')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(batch_id,approver_user_id)
);

CREATE TABLE IF NOT EXISTS settlement_batch_obligations (
  batch_id UUID NOT NULL REFERENCES settlement_batches(id) ON DELETE CASCADE,
  obligation_id UUID NOT NULL REFERENCES financial_obligations(id),
  PRIMARY KEY(batch_id,obligation_id)
);

CREATE TABLE IF NOT EXISTS farmer_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_user_id UUID NOT NULL REFERENCES users(id),
  credential_type VARCHAR(50) NOT NULL,
  source_record_type VARCHAR(40) NOT NULL,
  source_record_id UUID NOT NULL,
  credential_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS passport_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_user_id UUID NOT NULL REFERENCES users(id),
  recipient_user_id UUID NOT NULL REFERENCES users(id),
  scopes TEXT[] NOT NULL,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS weather_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(60) NOT NULL,
  latitude NUMERIC(9,6) NOT NULL,
  longitude NUMERIC(9,6) NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL,
  temperature_c NUMERIC(5,2),
  precipitation_mm NUMERIC(8,2),
  relative_humidity NUMERIC(5,2),
  wind_speed_kmh NUMERIC(7,2),
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider,latitude,longitude,observed_at)
);
CREATE TABLE IF NOT EXISTS weather_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_listing_id UUID REFERENCES crop_listings(id),
  agreement_id UUID REFERENCES purchase_agreements(id),
  location JSONB NOT NULL DEFAULT '{}'::jsonb,
  alert_type VARCHAR(50) NOT NULL,
  severity VARCHAR(16) NOT NULL,
  message TEXT NOT NULL,
  source_provider VARCHAR(60),
  source_observed_at TIMESTAMPTZ,
  acknowledged_by UUID REFERENCES users(id),
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS insurance_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  insurer_user_id UUID NOT NULL REFERENCES users(id),
  farmer_user_id UUID NOT NULL REFERENCES users(id),
  crop_listing_id UUID REFERENCES crop_listings(id),
  policy_reference VARCHAR(80) NOT NULL UNIQUE,
  policy_terms JSONB NOT NULL DEFAULT '{}'::jsonb,
  threshold_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
  coverage_amount NUMERIC(18,2) NOT NULL CHECK(coverage_amount >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  status VARCHAR(24) NOT NULL DEFAULT 'proposed',
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS insurance_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID NOT NULL REFERENCES insurance_policies(id),
  raised_by UUID NOT NULL REFERENCES users(id),
  event_type VARCHAR(60) NOT NULL,
  event_observed_at TIMESTAMPTZ,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  status VARCHAR(24) NOT NULL DEFAULT 'submitted',
  review_note TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_code VARCHAR(40) NOT NULL UNIQUE,
  raised_by UUID NOT NULL REFERENCES users(id),
  against_user_id UUID REFERENCES users(id),
  agreement_id UUID REFERENCES purchase_agreements(id),
  shipment_id UUID REFERENCES shipments(id),
  invoice_id UUID REFERENCES invoices(id),
  category VARCHAR(60) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open',
  resolution TEXT,
  resolved_by UUID REFERENCES users(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS dispute_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
  submitted_by UUID NOT NULL REFERENCES users(id),
  evidence_type VARCHAR(50) NOT NULL,
  description TEXT,
  storage_key TEXT,
  sha256 CHAR(66),
  blockchain_tx_hash VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS blockchain_anchors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(40) NOT NULL,
  entity_id UUID NOT NULL,
  document_hash CHAR(66) NOT NULL,
  chain_name VARCHAR(40) NOT NULL DEFAULT 'polygon-amoy',
  chain_id BIGINT NOT NULL DEFAULT 80002,
  contract_address VARCHAR(42),
  transaction_hash VARCHAR(80),
  block_number BIGINT,
  anchored_by UUID REFERENCES users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_chain_anchor_entity ON blockchain_anchors(entity_type,entity_id);
CREATE INDEX IF NOT EXISTS idx_chain_anchor_hash ON blockchain_anchors(document_hash);
CREATE TABLE IF NOT EXISTS blockchain_workflow_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type VARCHAR(60) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id UUID NOT NULL,
  event_hash CHAR(66) NOT NULL UNIQUE,
  chain_id BIGINT NOT NULL DEFAULT 80002,
  transaction_hash VARCHAR(80),
  block_number BIGINT,
  actor_user_id UUID REFERENCES users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id UUID REFERENCES users(id),
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID,
  ip_address INET,
  user_agent TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type,entity_id,created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category VARCHAR(50) NOT NULL,
  title VARCHAR(220) NOT NULL,
  body TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS private_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id),
  entity_type VARCHAR(40) NOT NULL,
  entity_id UUID,
  original_name TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  mime_type VARCHAR(120) NOT NULL,
  byte_size BIGINT NOT NULL,
  sha256 CHAR(66) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
