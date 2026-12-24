# AgriSettleX MariaDB integration

The application now uses the supplied `agrisettlex_db.sql` schema (MariaDB 10.4+/MySQL 8 compatible) instead of the earlier PostgreSQL draft schema. The original dump and its sample records are preserved in `sql/agrisettlex_db.sql`.

## 1. Import the database (XAMPP/phpMyAdmin)
1. Start Apache and MySQL in XAMPP.
2. Open `http://localhost/phpmyadmin`.
3. Create a database named **agrisettlex_db** using `utf8mb4_unicode_ci`.
4. Select it, choose **Import**, select `server/sql/agrisettlex_db.sql`, and run Import.

CLI alternative: `mysql -u root -p -e "CREATE DATABASE agrisettlex_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"` then `mysql -u root -p agrisettlex_db < server/sql/agrisettlex_db.sql`.

## 2. Configure and start the API
From `server/`, copy `.env.example` to `.env`. Set DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD to match your local MariaDB credentials. Set a private JWT_SECRET (32+ random characters). Then run:

```bash
npm install
npm run db:check
npm run db:seed   # optional: sets Demo@12345 for the four sample accounts
npm run dev
```

API health: `http://localhost:4000/health`. The frontend's `src/api-client.js` defaults to `http://localhost:4000/api/v1`; set `window.AGRISETTLEX_API_BASE` before loading that script if your API runs elsewhere.

## 3. Demo accounts
After `npm run db:seed`, sample accounts from the SQL dump can sign in using their email and password `Demo@12345`: `asha.demo@agrisettlex.test` (farmer), `rahul.demo@agrisettlex.test` (buyer), `mohan.demo@agrisettlex.test` (transporter), `admin.demo@agrisettlex.test` (admin). Change the password immediately for any non-demo use.

## 4. Integrated API
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
- `GET/POST /api/v1/listings` (farmer create; authenticated list/read)
- `GET /api/v1/dashboard/overview`
- `GET /api/v1/agreements`, `/invoices`, `/shipments`, `/settlements/batches`, `/blockchain/events`

Protected endpoints require `Authorization: Bearer <token>`. The supplied SQL dump contains sample records and placeholder password hashes; run the optional seed command before attempting to sign in with seeded accounts.

## Notes
This is a local development integration. The database is MariaDB and the current API routes use the exact table/column names in the supplied dump. The public landing page and existing demo workspace remain visually unchanged. The backend currently exposes read APIs for agreement/invoice/shipment/settlement records; write workflows for those modules, real payment rails, and Polygon deployment remain separate implementation/deployment steps. Blockchain hashes are references only and do not establish the truth of off-chain claims.
