# AgriSettleX

AgriSettleX frontend with a Node.js/Express API backed by the supplied MariaDB database.

**Backend setup:** see [`server/README-DATABASE.md`](server/README-DATABASE.md).

**Quick start:** import `server/sql/agrisettlex_db.sql` into MariaDB database `agrisettlex_db`, configure `server/.env`, run `npm install`, `npm run db:check`, optionally `npm run db:seed`, then `npm run dev` from `server/`.

**Blockchain setup:** see [`server/README-BLOCKCHAIN.md`](server/README-BLOCKCHAIN.md) for Polygon Amoy contract deployment, backend operator configuration, database migration and API usage. Blockchain writes are disabled until a contract and operator wallet are configured.
