-- AgriSettleX invoice duplicate-protection migration (MariaDB/MySQL)
-- Back up agrisettlex_db first. Run once. Only needed for databases created BEFORE this change;
-- a fresh import of agrisettlex_db.sql already contains these indexes.

-- 1) These two queries must return ZERO rows, otherwise the ALTER below will fail.
--    If they return rows, resolve the duplicates (e.g. mark or remove the extra invoices) first.
SELECT document_hash, COUNT(*) AS copies
  FROM invoices
 WHERE document_hash IS NOT NULL
 GROUP BY document_hash
HAVING COUNT(*) > 1;

SELECT issuer_id, invoice_number, COUNT(*) AS copies
  FROM invoices
 GROUP BY issuer_id, invoice_number
HAVING COUNT(*) > 1;

-- 2) Add the unique indexes (NULL document_hash values are allowed multiple times).
ALTER TABLE invoices
  ADD UNIQUE KEY uq_invoice_document_hash (document_hash),
  ADD UNIQUE KEY uq_invoice_issuer_number (issuer_id, invoice_number);
