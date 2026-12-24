-- AgriSettleX Smart Settlement safety migration (MariaDB/MySQL)
-- Run once in phpMyAdmin after backing up agrisettlex_db.
CREATE TABLE IF NOT EXISTS settlement_batch_approvals (
  approval_id INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  batch_id INT(10) UNSIGNED NOT NULL,
  user_id INT(10) UNSIGNED NOT NULL,
  decision VARCHAR(20) NOT NULL DEFAULT 'approved',
  note VARCHAR(300) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (approval_id),
  UNIQUE KEY uq_settlement_batch_user (batch_id, user_id),
  KEY idx_settlement_approval_user (user_id),
  CONSTRAINT fk_settlement_approval_batch FOREIGN KEY (batch_id) REFERENCES settlement_batches(batch_id) ON DELETE CASCADE,
  CONSTRAINT fk_settlement_approval_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
