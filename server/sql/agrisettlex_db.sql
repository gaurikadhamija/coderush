-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Nov 27, 2026 at 05:46 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `agrisettlex_db`
--

-- --------------------------------------------------------

--
-- Table structure for table `agreements`
--

CREATE TABLE `agreements` (
  `agreement_id` int(10) UNSIGNED NOT NULL,
  `listing_id` int(10) UNSIGNED NOT NULL,
  `farmer_id` int(10) UNSIGNED NOT NULL,
  `buyer_id` int(10) UNSIGNED NOT NULL,
  `agreed_quantity` decimal(12,2) NOT NULL,
  `agreed_price` decimal(12,2) NOT NULL,
  `delivery_date` date DEFAULT NULL,
  `status` varchar(30) DEFAULT 'pending',
  `document_hash` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `agreements`
--

INSERT INTO `agreements` (`agreement_id`, `listing_id`, `farmer_id`, `buyer_id`, `agreed_quantity`, `agreed_price`, `delivery_date`, `status`, `document_hash`, `created_at`) VALUES
(1, 1, 5, 6, 50.00, 2500.00, '2026-12-05', 'active', NULL, '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `blockchain_events`
--

CREATE TABLE `blockchain_events` (
  `event_id` int(10) UNSIGNED NOT NULL,
  `initiated_by` int(10) UNSIGNED NOT NULL,
  `entity_type` varchar(50) NOT NULL,
  `entity_id` int(10) UNSIGNED NOT NULL,
  `event_type` varchar(100) NOT NULL,
  `transaction_hash` varchar(255) DEFAULT NULL,
  `network_name` varchar(100) DEFAULT NULL,
  `event_status` varchar(30) DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `blockchain_events`
--

INSERT INTO `blockchain_events` (`event_id`, `initiated_by`, `entity_type`, `entity_id`, `event_type`, `transaction_hash`, `network_name`, `event_status`, `created_at`) VALUES
(1, 8, 'invoice', 1, 'INVOICE_CREATED', NULL, 'DEMO_NETWORK', 'pending', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `crop_listings`
--

CREATE TABLE `crop_listings` (
  `listing_id` int(10) UNSIGNED NOT NULL,
  `farmer_id` int(10) UNSIGNED NOT NULL,
  `crop_name` varchar(100) NOT NULL,
  `quantity` decimal(12,2) NOT NULL,
  `expected_price` decimal(12,2) NOT NULL,
  `location` varchar(255) DEFAULT NULL,
  `status` varchar(30) DEFAULT 'available',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `crop_listings`
--

INSERT INTO `crop_listings` (`listing_id`, `farmer_id`, `crop_name`, `quantity`, `expected_price`, `location`, `status`, `created_at`) VALUES
(1, 5, 'Wheat', 50.00, 2500.00, 'Hapur, Uttar Pradesh', 'sold', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `delivery_confirmations`
--

CREATE TABLE `delivery_confirmations` (
  `confirmation_id` int(10) UNSIGNED NOT NULL,
  `shipment_id` int(10) UNSIGNED NOT NULL,
  `confirmed_by` int(10) UNSIGNED NOT NULL,
  `received_quantity` decimal(12,2) NOT NULL,
  `quality_status` varchar(30) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `confirmed_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `delivery_confirmations`
--

INSERT INTO `delivery_confirmations` (`confirmation_id`, `shipment_id`, `confirmed_by`, `received_quantity`, `quality_status`, `remarks`, `confirmed_at`) VALUES
(1, 1, 6, 50.00, 'accepted', 'Demo delivery accepted in full', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `financial_obligations`
--

CREATE TABLE `financial_obligations` (
  `obligation_id` int(10) UNSIGNED NOT NULL,
  `invoice_id` int(10) UNSIGNED DEFAULT NULL,
  `debtor_id` int(10) UNSIGNED NOT NULL,
  `creditor_id` int(10) UNSIGNED NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `currency` char(3) NOT NULL DEFAULT 'INR',
  `obligation_type` varchar(40) NOT NULL DEFAULT 'invoice_payable',
  `reference_code` varchar(80) DEFAULT NULL,
  `notes` varchar(300) DEFAULT NULL,
  `due_date` date DEFAULT NULL,
  `status` varchar(30) DEFAULT 'pending',
  `verified` tinyint(1) NOT NULL DEFAULT 0,
  `is_settled` tinyint(1) NOT NULL DEFAULT 0,
  `reserved_batch_id` int(10) UNSIGNED DEFAULT NULL,
  `created_by` int(10) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `financial_obligations`
--

INSERT INTO `financial_obligations` (`obligation_id`, `invoice_id`, `debtor_id`, `creditor_id`, `amount`, `currency`, `obligation_type`, `reference_code`, `notes`, `due_date`, `status`, `verified`, `is_settled`, `reserved_batch_id`, `created_by`, `created_at`) VALUES
(1, 1, 6, 5, 125000.00, 'INR', 'invoice_payable', 'INV-AGX-001', 'Wheat crop invoice payable (50 MT)', '2026-12-15', 'verified', 1, 0, NULL, 5, '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `invoices`
--

CREATE TABLE `invoices` (
  `invoice_id` int(10) UNSIGNED NOT NULL,
  `agreement_id` int(10) UNSIGNED NOT NULL,
  `issuer_id` int(10) UNSIGNED NOT NULL,
  `invoice_number` varchar(100) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `due_date` date DEFAULT NULL,
  `document_hash` varchar(255) DEFAULT NULL,
  `storage_key` varchar(255) DEFAULT NULL,
  `original_file_name` varchar(255) DEFAULT NULL,
  `status` varchar(30) DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `invoices`
--

INSERT INTO `invoices` (`invoice_id`, `agreement_id`, `issuer_id`, `invoice_number`, `amount`, `due_date`, `document_hash`, `storage_key`, `original_file_name`, `status`, `created_at`) VALUES
(1, 1, 5, 'INV-AGX-001', 125000.00, '2026-12-15', NULL, NULL, NULL, 'pending', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `invoice_checks`
--

CREATE TABLE `invoice_checks` (
  `check_id` int(10) UNSIGNED NOT NULL,
  `invoice_id` int(10) UNSIGNED NOT NULL,
  `matched_invoice_id` int(10) UNSIGNED DEFAULT NULL,
  `check_result` enum('unique','duplicate','review_required') NOT NULL,
  `checked_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `invoice_checks`
--

INSERT INTO `invoice_checks` (`check_id`, `invoice_id`, `matched_invoice_id`, `check_result`, `checked_at`) VALUES
(1, 1, NULL, 'unique', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `passport_credentials`
--

CREATE TABLE `passport_credentials` (
  `credential_id` int(10) UNSIGNED NOT NULL,
  `farmer_id` int(10) UNSIGNED NOT NULL,
  `credential_type` varchar(100) NOT NULL,
  `source_type` varchar(50) DEFAULT NULL,
  `source_id` int(10) UNSIGNED DEFAULT NULL,
  `verification_status` varchar(30) DEFAULT 'pending',
  `issued_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `passport_credentials`
--

INSERT INTO `passport_credentials` (`credential_id`, `farmer_id`, `credential_type`, `source_type`, `source_id`, `verification_status`, `issued_at`, `created_at`) VALUES
(1, 5, 'Verified Crop Sale', 'invoice', 1, 'verified', '2026-11-27 21:42:51', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `settlement_batches`
--

CREATE TABLE `settlement_batches` (
  `batch_id` int(10) UNSIGNED NOT NULL,
  `created_by` int(10) UNSIGNED NOT NULL,
  `total_amount` decimal(14,2) DEFAULT 0.00,
  `gross_amount` decimal(14,2) DEFAULT 0.00,
  `savings_amount` decimal(14,2) DEFAULT 0.00,
  `currency` char(3) NOT NULL DEFAULT 'INR',
  `transfer_count` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `participants_summary` varchar(500) DEFAULT NULL,
  `status` varchar(30) DEFAULT 'proposed',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `settlement_batches`
--

INSERT INTO `settlement_batches` (`batch_id`, `created_by`, `total_amount`, `gross_amount`, `savings_amount`, `currency`, `transfer_count`, `participants_summary`, `status`, `created_at`) VALUES
(1, 8, 125000.00, 125000.00, 0.00, 'INR', 1, 'Ananya Deshmukh, Harpreet Singh', 'proposed', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `settlement_batch_items`
--

CREATE TABLE `settlement_batch_items` (
  `item_id` int(10) UNSIGNED NOT NULL,
  `batch_id` int(10) UNSIGNED NOT NULL,
  `obligation_id` int(10) UNSIGNED NOT NULL,
  `included_amount` decimal(12,2) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `settlement_batch_items`
--

INSERT INTO `settlement_batch_items` (`item_id`, `batch_id`, `obligation_id`, `included_amount`) VALUES
(1, 1, 1, 125000.00);

-- --------------------------------------------------------

--
-- Table structure for table `settlement_transfers`
--

CREATE TABLE `settlement_transfers` (
  `transfer_id` int(10) UNSIGNED NOT NULL,
  `batch_id` int(10) UNSIGNED NOT NULL,
  `payer_id` int(10) UNSIGNED NOT NULL,
  `payee_id` int(10) UNSIGNED NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `status` varchar(30) DEFAULT 'proposed',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `settlement_transfers`
--

INSERT INTO `settlement_transfers` (`transfer_id`, `batch_id`, `payer_id`, `payee_id`, `amount`, `status`, `created_at`) VALUES
(1, 1, 6, 5, 125000.00, 'proposed', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `shipments`
--

CREATE TABLE `shipments` (
  `shipment_id` int(10) UNSIGNED NOT NULL,
  `agreement_id` int(10) UNSIGNED NOT NULL,
  `transporter_id` int(10) UNSIGNED DEFAULT NULL,
  `tracking_reference` varchar(100) DEFAULT NULL,
  `dispatch_date` datetime DEFAULT NULL,
  `status` varchar(30) DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `shipments`
--

INSERT INTO `shipments` (`shipment_id`, `agreement_id`, `transporter_id`, `tracking_reference`, `dispatch_date`, `status`, `created_at`) VALUES
(1, 1, 7, 'AGX-DEMO-001', '2026-11-27 21:42:51', 'delivered', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `user_id` int(10) UNSIGNED NOT NULL,
  `name` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('farmer','buyer','transporter','warehouse','financier','insurer','admin') NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`user_id`, `name`, `email`, `password_hash`, `role`, `phone`, `address`, `created_at`) VALUES
(5, 'Asha Sharma', 'asha.demo@agrisettlex.test', 'DEMO_HASH_REPLACE_BEFORE_LOGIN', 'farmer', '9000000001', 'Hapur, Uttar Pradesh', '2026-11-27 16:12:51'),
(6, 'Rahul Verma', 'rahul.demo@agrisettlex.test', 'DEMO_HASH_REPLACE_BEFORE_LOGIN', 'buyer', '9000000002', 'Meerut, Uttar Pradesh', '2026-11-27 16:12:51'),
(7, 'Mohan Singh', 'mohan.demo@agrisettlex.test', 'DEMO_HASH_REPLACE_BEFORE_LOGIN', 'transporter', '9000000003', 'Ghaziabad, Uttar Pradesh', '2026-11-27 16:12:51'),
(8, 'Admin Demo', 'admin.demo@agrisettlex.test', 'DEMO_HASH_REPLACE_BEFORE_LOGIN', 'admin', '9000000004', 'Demo Office', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `weather_alerts`
--

CREATE TABLE `weather_alerts` (
  `alert_id` int(10) UNSIGNED NOT NULL,
  `weather_id` int(10) UNSIGNED NOT NULL,
  `user_id` int(10) UNSIGNED NOT NULL,
  `listing_id` int(10) UNSIGNED DEFAULT NULL,
  `alert_type` varchar(50) NOT NULL,
  `severity` varchar(30) DEFAULT NULL,
  `risk_score` decimal(5,2) DEFAULT NULL,
  `estimated_impact` decimal(12,2) DEFAULT NULL,
  `message` text DEFAULT NULL,
  `recommended_action` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `weather_alerts`
--

INSERT INTO `weather_alerts` (`alert_id`, `weather_id`, `user_id`, `listing_id`, `alert_type`, `severity`, `risk_score`, `estimated_impact`, `message`, `recommended_action`, `created_at`) VALUES
(1, 1, 5, 1, 'Weather monitoring', 'medium', 35.00, 5000.00, 'Demonstration weather alert for wheat listing', 'Monitor local weather updates', '2026-11-27 16:12:51');

-- --------------------------------------------------------

--
-- Table structure for table `weather_records`
--

CREATE TABLE `weather_records` (
  `weather_id` int(10) UNSIGNED NOT NULL,
  `location` varchar(255) NOT NULL,
  `temperature` decimal(6,2) DEFAULT NULL,
  `rainfall` decimal(8,2) DEFAULT NULL,
  `humidity` decimal(5,2) DEFAULT NULL,
  `weather_condition` varchar(100) DEFAULT NULL,
  `source` varchar(100) DEFAULT NULL,
  `recorded_at` datetime NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `weather_records`
--

INSERT INTO `weather_records` (`weather_id`, `location`, `temperature`, `rainfall`, `humidity`, `weather_condition`, `source`, `recorded_at`, `created_at`) VALUES
(1, 'Hapur, Uttar Pradesh', 27.50, 2.00, 65.00, 'Partly cloudy', 'DEMO_DATA', '2026-11-27 21:42:51', '2026-11-27 16:12:51');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `agreements`
--
ALTER TABLE `agreements`
  ADD PRIMARY KEY (`agreement_id`),
  ADD KEY `fk_agreement_listing` (`listing_id`),
  ADD KEY `fk_agreement_farmer` (`farmer_id`),
  ADD KEY `fk_agreement_buyer` (`buyer_id`);

--
-- Indexes for table `blockchain_events`
--
ALTER TABLE `blockchain_events`
  ADD PRIMARY KEY (`event_id`),
  ADD KEY `fk_blockchain_initiator` (`initiated_by`),
  ADD KEY `idx_blockchain_entity` (`entity_type`,`entity_id`),
  ADD KEY `idx_blockchain_status` (`event_status`);

--
-- Indexes for table `crop_listings`
--
ALTER TABLE `crop_listings`
  ADD PRIMARY KEY (`listing_id`),
  ADD KEY `fk_listing_farmer` (`farmer_id`),
  ADD KEY `idx_listing_status` (`status`),
  ADD KEY `idx_crop_name` (`crop_name`);

--
-- Indexes for table `delivery_confirmations`
--
ALTER TABLE `delivery_confirmations`
  ADD PRIMARY KEY (`confirmation_id`),
  ADD KEY `fk_confirmation_shipment` (`shipment_id`),
  ADD KEY `fk_confirmation_user` (`confirmed_by`);

--
-- Indexes for table `financial_obligations`
--
ALTER TABLE `financial_obligations`
  ADD PRIMARY KEY (`obligation_id`),
  ADD UNIQUE KEY `invoice_id` (`invoice_id`),
  ADD KEY `fk_obligation_debtor` (`debtor_id`),
  ADD KEY `fk_obligation_creditor` (`creditor_id`);

--
-- Indexes for table `invoices`
--
ALTER TABLE `invoices`
  ADD PRIMARY KEY (`invoice_id`),
  ADD KEY `fk_invoice_agreement` (`agreement_id`),
  ADD KEY `fk_invoice_issuer` (`issuer_id`),
  ADD KEY `idx_invoice_number` (`invoice_number`),
  ADD UNIQUE KEY `uq_invoice_document_hash` (`document_hash`),
  ADD UNIQUE KEY `uq_invoice_issuer_number` (`issuer_id`, `invoice_number`);

--
-- Indexes for table `invoice_checks`
--
ALTER TABLE `invoice_checks`
  ADD PRIMARY KEY (`check_id`),
  ADD KEY `fk_check_invoice` (`invoice_id`),
  ADD KEY `fk_check_matched_invoice` (`matched_invoice_id`),
  ADD KEY `idx_check_result` (`check_result`);

--
-- Indexes for table `passport_credentials`
--
ALTER TABLE `passport_credentials`
  ADD PRIMARY KEY (`credential_id`),
  ADD KEY `fk_credential_farmer` (`farmer_id`),
  ADD KEY `idx_credential_status` (`verification_status`);

--
-- Indexes for table `settlement_batches`
--
ALTER TABLE `settlement_batches`
  ADD PRIMARY KEY (`batch_id`),
  ADD KEY `fk_batch_creator` (`created_by`),
  ADD KEY `idx_batch_status` (`status`);

--
-- Indexes for table `settlement_batch_items`
--
ALTER TABLE `settlement_batch_items`
  ADD PRIMARY KEY (`item_id`),
  ADD UNIQUE KEY `uq_batch_obligation` (`batch_id`,`obligation_id`),
  ADD KEY `fk_item_obligation` (`obligation_id`);

--
-- Indexes for table `settlement_transfers`
--
ALTER TABLE `settlement_transfers`
  ADD PRIMARY KEY (`transfer_id`),
  ADD KEY `fk_transfer_batch` (`batch_id`),
  ADD KEY `fk_transfer_payer` (`payer_id`),
  ADD KEY `fk_transfer_payee` (`payee_id`);

--
-- Indexes for table `shipments`
--
ALTER TABLE `shipments`
  ADD PRIMARY KEY (`shipment_id`),
  ADD KEY `fk_shipment_agreement` (`agreement_id`),
  ADD KEY `fk_shipment_transporter` (`transporter_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`user_id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- Indexes for table `weather_alerts`
--
ALTER TABLE `weather_alerts`
  ADD PRIMARY KEY (`alert_id`),
  ADD KEY `fk_alert_weather` (`weather_id`),
  ADD KEY `fk_alert_user` (`user_id`),
  ADD KEY `fk_alert_listing` (`listing_id`);

--
-- Indexes for table `weather_records`
--
ALTER TABLE `weather_records`
  ADD PRIMARY KEY (`weather_id`),
  ADD KEY `idx_weather_location_date` (`location`,`recorded_at`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `agreements`
--
ALTER TABLE `agreements`
  MODIFY `agreement_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `blockchain_events`
--
ALTER TABLE `blockchain_events`
  MODIFY `event_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `crop_listings`
--
ALTER TABLE `crop_listings`
  MODIFY `listing_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `delivery_confirmations`
--
ALTER TABLE `delivery_confirmations`
  MODIFY `confirmation_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `financial_obligations`
--
ALTER TABLE `financial_obligations`
  MODIFY `obligation_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `invoices`
--
ALTER TABLE `invoices`
  MODIFY `invoice_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `invoice_checks`
--
ALTER TABLE `invoice_checks`
  MODIFY `check_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `passport_credentials`
--
ALTER TABLE `passport_credentials`
  MODIFY `credential_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `settlement_batches`
--
ALTER TABLE `settlement_batches`
  MODIFY `batch_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `settlement_batch_items`
--
ALTER TABLE `settlement_batch_items`
  MODIFY `item_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `settlement_transfers`
--
ALTER TABLE `settlement_transfers`
  MODIFY `transfer_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `shipments`
--
ALTER TABLE `shipments`
  MODIFY `shipment_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `user_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

--
-- AUTO_INCREMENT for table `weather_alerts`
--
ALTER TABLE `weather_alerts`
  MODIFY `alert_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `weather_records`
--
ALTER TABLE `weather_records`
  MODIFY `weather_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `agreements`
--
ALTER TABLE `agreements`
  ADD CONSTRAINT `fk_agreement_buyer` FOREIGN KEY (`buyer_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_agreement_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_agreement_listing` FOREIGN KEY (`listing_id`) REFERENCES `crop_listings` (`listing_id`) ON UPDATE CASCADE;

--
-- Constraints for table `blockchain_events`
--
ALTER TABLE `blockchain_events`
  ADD CONSTRAINT `fk_blockchain_initiator` FOREIGN KEY (`initiated_by`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE;

--
-- Constraints for table `crop_listings`
--
ALTER TABLE `crop_listings`
  ADD CONSTRAINT `fk_listing_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE;

--
-- Constraints for table `delivery_confirmations`
--
ALTER TABLE `delivery_confirmations`
  ADD CONSTRAINT `fk_confirmation_shipment` FOREIGN KEY (`shipment_id`) REFERENCES `shipments` (`shipment_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_confirmation_user` FOREIGN KEY (`confirmed_by`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE;

--
-- Constraints for table `financial_obligations`
--
ALTER TABLE `financial_obligations`
  ADD CONSTRAINT `fk_obligation_creditor` FOREIGN KEY (`creditor_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_obligation_debtor` FOREIGN KEY (`debtor_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_obligation_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`invoice_id`) ON UPDATE CASCADE;

--
-- Constraints for table `invoices`
--
ALTER TABLE `invoices`
  ADD CONSTRAINT `fk_invoice_agreement` FOREIGN KEY (`agreement_id`) REFERENCES `agreements` (`agreement_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_invoice_issuer` FOREIGN KEY (`issuer_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE;

--
-- Constraints for table `invoice_checks`
--
ALTER TABLE `invoice_checks`
  ADD CONSTRAINT `fk_check_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`invoice_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_check_matched_invoice` FOREIGN KEY (`matched_invoice_id`) REFERENCES `invoices` (`invoice_id`) ON UPDATE CASCADE;

--
-- Constraints for table `passport_credentials`
--
ALTER TABLE `passport_credentials`
  ADD CONSTRAINT `fk_credential_farmer` FOREIGN KEY (`farmer_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE;

--
-- Constraints for table `settlement_batches`
--
ALTER TABLE `settlement_batches`
  ADD CONSTRAINT `fk_batch_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE;

--
-- Constraints for table `settlement_batch_items`
--
ALTER TABLE `settlement_batch_items`
  ADD CONSTRAINT `fk_item_batch` FOREIGN KEY (`batch_id`) REFERENCES `settlement_batches` (`batch_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_item_obligation` FOREIGN KEY (`obligation_id`) REFERENCES `financial_obligations` (`obligation_id`) ON UPDATE CASCADE;

--
-- Constraints for table `settlement_transfers`
--
ALTER TABLE `settlement_transfers`
  ADD CONSTRAINT `fk_transfer_batch` FOREIGN KEY (`batch_id`) REFERENCES `settlement_batches` (`batch_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_transfer_payee` FOREIGN KEY (`payee_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_transfer_payer` FOREIGN KEY (`payer_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE;

--
-- Constraints for table `shipments`
--
ALTER TABLE `shipments`
  ADD CONSTRAINT `fk_shipment_agreement` FOREIGN KEY (`agreement_id`) REFERENCES `agreements` (`agreement_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_shipment_transporter` FOREIGN KEY (`transporter_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE;

--
-- Constraints for table `weather_alerts`
--
ALTER TABLE `weather_alerts`
  ADD CONSTRAINT `fk_alert_listing` FOREIGN KEY (`listing_id`) REFERENCES `crop_listings` (`listing_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_alert_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_alert_weather` FOREIGN KEY (`weather_id`) REFERENCES `weather_records` (`weather_id`) ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;


-- Blockchain proof storage: only hashes and transaction metadata are stored on-chain/off-chain.
CREATE TABLE IF NOT EXISTS `blockchain_anchors` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `entity_type` VARCHAR(50) NOT NULL,
  `entity_id` VARCHAR(100) NOT NULL,
  `document_hash` CHAR(66) NOT NULL,
  `chain_id` BIGINT UNSIGNED NULL,
  `contract_address` VARCHAR(42) NULL,
  `transaction_hash` VARCHAR(66) NULL,
  `block_number` BIGINT UNSIGNED NULL,
  `anchored_by` BIGINT UNSIGNED NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'confirmed',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `confirmed_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_blockchain_document_hash` (`document_hash`),
  KEY `idx_blockchain_anchor_entity` (`entity_type`, `entity_id`),
  KEY `idx_blockchain_anchor_actor` (`anchored_by`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `blockchain_workflow_events` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_type` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(50) NOT NULL,
  `entity_id` VARCHAR(100) NOT NULL,
  `event_hash` CHAR(66) NOT NULL,
  `chain_id` BIGINT UNSIGNED NULL,
  `transaction_hash` VARCHAR(66) NULL,
  `block_number` BIGINT UNSIGNED NULL,
  `actor_user_id` BIGINT UNSIGNED NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'confirmed',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_blockchain_event_hash` (`event_hash`),
  KEY `idx_blockchain_workflow_entity` (`entity_type`, `entity_id`),
  KEY `idx_blockchain_workflow_actor` (`actor_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `disputes` (
  `dispute_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `dispute_code` VARCHAR(40) NOT NULL,
  `raised_by` INT(10) UNSIGNED NOT NULL,
  `entity_type` VARCHAR(50) NOT NULL DEFAULT 'invoice',
  `entity_id` VARCHAR(100) NOT NULL,
  `category` VARCHAR(80) NOT NULL,
  `description` TEXT NOT NULL,
  `status` VARCHAR(30) NOT NULL DEFAULT 'open',
  `resolution` TEXT NULL,
  `resolved_by` INT(10) UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `resolved_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`dispute_id`),
  UNIQUE KEY `uq_dispute_code` (`dispute_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
