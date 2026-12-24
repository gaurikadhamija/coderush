import {
  bigint,
  date,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  user_id: serial('user_id').primaryKey(),
  uid: text('uid').unique(),
  name: varchar('name', { length: 100 }).notNull(),
  email: varchar('email', { length: 150 }).notNull().unique(),
  password_hash: varchar('password_hash', { length: 255 }).notNull(),
  role: varchar('role', { length: 30 }).notNull(),
  phone: varchar('phone', { length: 20 }),
  address: text('address'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const crop_listings = pgTable(
  'crop_listings',
  {
    listing_id: serial('listing_id').primaryKey(),
    farmer_id: integer('farmer_id')
      .references(() => users.user_id)
      .notNull(),
    crop_name: varchar('crop_name', { length: 100 }).notNull(),
    quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull(),
    expected_price: numeric('expected_price', { precision: 12, scale: 2 }).notNull(),
    location: varchar('location', { length: 255 }),
    status: varchar('status', { length: 30 }).default('available'),
    created_at: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_listing_status').on(table.status),
    index('idx_crop_name').on(table.crop_name),
  ]
);

export const agreements = pgTable('agreements', {
  agreement_id: serial('agreement_id').primaryKey(),
  listing_id: integer('listing_id')
    .references(() => crop_listings.listing_id)
    .notNull(),
  farmer_id: integer('farmer_id')
    .references(() => users.user_id)
    .notNull(),
  buyer_id: integer('buyer_id')
    .references(() => users.user_id)
    .notNull(),
  agreed_quantity: numeric('agreed_quantity', { precision: 12, scale: 2 }).notNull(),
  agreed_price: numeric('agreed_price', { precision: 12, scale: 2 }).notNull(),
  delivery_date: date('delivery_date'),
  status: varchar('status', { length: 30 }).default('pending'),
  document_hash: varchar('document_hash', { length: 255 }),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const shipments = pgTable('shipments', {
  shipment_id: serial('shipment_id').primaryKey(),
  agreement_id: integer('agreement_id')
    .references(() => agreements.agreement_id)
    .notNull(),
  transporter_id: integer('transporter_id').references(() => users.user_id),
  tracking_reference: varchar('tracking_reference', { length: 100 }),
  dispatch_date: timestamp('dispatch_date'),
  status: varchar('status', { length: 30 }).default('pending'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const delivery_confirmations = pgTable('delivery_confirmations', {
  confirmation_id: serial('confirmation_id').primaryKey(),
  shipment_id: integer('shipment_id')
    .references(() => shipments.shipment_id)
    .notNull(),
  confirmed_by: integer('confirmed_by')
    .references(() => users.user_id)
    .notNull(),
  received_quantity: numeric('received_quantity', { precision: 12, scale: 2 }).notNull(),
  quality_status: varchar('quality_status', { length: 30 }),
  remarks: text('remarks'),
  confirmed_at: timestamp('confirmed_at').defaultNow().notNull(),
});

export const invoices = pgTable(
  'invoices',
  {
    invoice_id: serial('invoice_id').primaryKey(),
    agreement_id: integer('agreement_id')
      .references(() => agreements.agreement_id)
      .notNull(),
    issuer_id: integer('issuer_id')
      .references(() => users.user_id)
      .notNull(),
    invoice_number: varchar('invoice_number', { length: 100 }).notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    due_date: date('due_date'),
    document_hash: varchar('document_hash', { length: 255 }),
    storage_key: varchar('storage_key', { length: 255 }),
    original_file_name: varchar('original_file_name', { length: 255 }),
    status: varchar('status', { length: 30 }).default('pending'),
    created_at: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_invoice_number').on(table.invoice_number)]
);

export const invoice_checks = pgTable('invoice_checks', {
  check_id: serial('check_id').primaryKey(),
  invoice_id: integer('invoice_id')
    .references(() => invoices.invoice_id)
    .notNull(),
  matched_invoice_id: integer('matched_invoice_id').references(() => invoices.invoice_id),
  check_result: varchar('check_result', { length: 30 }).notNull(),
  checked_at: timestamp('checked_at').defaultNow().notNull(),
});

export const financial_obligations = pgTable('financial_obligations', {
  obligation_id: serial('obligation_id').primaryKey(),
  invoice_id: integer('invoice_id')
    .references(() => invoices.invoice_id)
    .notNull()
    .unique(),
  debtor_id: integer('debtor_id')
    .references(() => users.user_id)
    .notNull(),
  creditor_id: integer('creditor_id')
    .references(() => users.user_id)
    .notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  due_date: date('due_date'),
  status: varchar('status', { length: 30 }).default('pending'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const settlement_batches = pgTable('settlement_batches', {
  batch_id: serial('batch_id').primaryKey(),
  created_by: integer('created_by')
    .references(() => users.user_id)
    .notNull(),
  total_amount: numeric('total_amount', { precision: 14, scale: 2 }).default('0.00'),
  status: varchar('status', { length: 30 }).default('proposed'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const settlement_batch_items = pgTable(
  'settlement_batch_items',
  {
    item_id: serial('item_id').primaryKey(),
    batch_id: integer('batch_id')
      .references(() => settlement_batches.batch_id)
      .notNull(),
    obligation_id: integer('obligation_id')
      .references(() => financial_obligations.obligation_id)
      .notNull(),
    included_amount: numeric('included_amount', { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [uniqueIndex('uq_batch_obligation').on(table.batch_id, table.obligation_id)]
);

export const settlement_transfers = pgTable('settlement_transfers', {
  transfer_id: serial('transfer_id').primaryKey(),
  batch_id: integer('batch_id')
    .references(() => settlement_batches.batch_id)
    .notNull(),
  payer_id: integer('payer_id')
    .references(() => users.user_id)
    .notNull(),
  payee_id: integer('payee_id')
    .references(() => users.user_id)
    .notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  status: varchar('status', { length: 30 }).default('proposed'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const passport_credentials = pgTable('passport_credentials', {
  credential_id: serial('credential_id').primaryKey(),
  farmer_id: integer('farmer_id')
    .references(() => users.user_id)
    .notNull(),
  credential_type: varchar('credential_type', { length: 100 }).notNull(),
  source_type: varchar('source_type', { length: 50 }),
  source_id: integer('source_id'),
  verification_status: varchar('verification_status', { length: 30 }).default('pending'),
  issued_at: timestamp('issued_at'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const weather_records = pgTable('weather_records', {
  weather_id: serial('weather_id').primaryKey(),
  location: varchar('location', { length: 255 }).notNull(),
  temperature: numeric('temperature', { precision: 6, scale: 2 }),
  rainfall: numeric('rainfall', { precision: 8, scale: 2 }),
  humidity: numeric('humidity', { precision: 5, scale: 2 }),
  weather_condition: varchar('weather_condition', { length: 100 }),
  source: varchar('source', { length: 100 }),
  recorded_at: timestamp('recorded_at').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const weather_alerts = pgTable('weather_alerts', {
  alert_id: serial('alert_id').primaryKey(),
  weather_id: integer('weather_id')
    .references(() => weather_records.weather_id)
    .notNull(),
  user_id: integer('user_id')
    .references(() => users.user_id)
    .notNull(),
  listing_id: integer('listing_id').references(() => crop_listings.listing_id),
  alert_type: varchar('alert_type', { length: 50 }).notNull(),
  severity: varchar('severity', { length: 30 }),
  risk_score: numeric('risk_score', { precision: 5, scale: 2 }),
  estimated_impact: numeric('estimated_impact', { precision: 12, scale: 2 }),
  message: text('message'),
  recommended_action: text('recommended_action'),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

export const blockchain_events = pgTable(
  'blockchain_events',
  {
    event_id: serial('event_id').primaryKey(),
    initiated_by: integer('initiated_by')
      .references(() => users.user_id)
      .notNull(),
    entity_type: varchar('entity_type', { length: 50 }).notNull(),
    entity_id: integer('entity_id').notNull(),
    event_type: varchar('event_type', { length: 100 }).notNull(),
    transaction_hash: varchar('transaction_hash', { length: 255 }),
    network_name: varchar('network_name', { length: 100 }),
    event_status: varchar('event_status', { length: 30 }).default('pending'),
    created_at: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_blockchain_entity').on(table.entity_type, table.entity_id),
    index('idx_blockchain_status').on(table.event_status),
  ]
);

export const blockchain_anchors = pgTable(
  'blockchain_anchors',
  {
    id: serial('id').primaryKey(),
    entity_type: varchar('entity_type', { length: 50 }).notNull(),
    entity_id: varchar('entity_id', { length: 100 }).notNull(),
    document_hash: varchar('document_hash', { length: 66 }).notNull().unique(),
    chain_id: bigint('chain_id', { mode: 'number' }),
    contract_address: varchar('contract_address', { length: 42 }),
    transaction_hash: varchar('transaction_hash', { length: 66 }),
    block_number: bigint('block_number', { mode: 'number' }),
    anchored_by: bigint('anchored_by', { mode: 'number' }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('confirmed'),
    created_at: timestamp('created_at').defaultNow().notNull(),
    confirmed_at: timestamp('confirmed_at'),
  },
  (table) => [
    index('idx_blockchain_anchor_entity').on(table.entity_type, table.entity_id),
    index('idx_blockchain_anchor_actor').on(table.anchored_by),
  ]
);

export const blockchain_workflow_events = pgTable(
  'blockchain_workflow_events',
  {
    id: serial('id').primaryKey(),
    event_type: varchar('event_type', { length: 100 }).notNull(),
    entity_type: varchar('entity_type', { length: 50 }).notNull(),
    entity_id: varchar('entity_id', { length: 100 }).notNull(),
    event_hash: varchar('event_hash', { length: 66 }).notNull().unique(),
    chain_id: bigint('chain_id', { mode: 'number' }),
    transaction_hash: varchar('transaction_hash', { length: 66 }),
    block_number: bigint('block_number', { mode: 'number' }),
    actor_user_id: bigint('actor_user_id', { mode: 'number' }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('confirmed'),
    created_at: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_blockchain_workflow_entity').on(table.entity_type, table.entity_id),
    index('idx_blockchain_workflow_actor').on(table.actor_user_id),
  ]
);

export const disputes = pgTable('disputes', {
  dispute_id: serial('dispute_id').primaryKey(),
  dispute_code: varchar('dispute_code', { length: 40 }).notNull().unique(),
  raised_by: integer('raised_by').notNull(),
  entity_type: varchar('entity_type', { length: 50 }).notNull().default('invoice'),
  entity_id: varchar('entity_id', { length: 100 }).notNull(),
  category: varchar('category', { length: 80 }).notNull(),
  description: text('description').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('open'),
  resolution: text('resolution'),
  resolved_by: integer('resolved_by'),
  created_at: timestamp('created_at').defaultNow().notNull(),
  resolved_at: timestamp('resolved_at'),
});
