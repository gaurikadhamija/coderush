AgriSettleX Smart Settlement safety patch

Included changes:
- server/src/config/db.js: adds a MariaDB transaction helper used by settlement batch creation, approvals and completion.
- server/src/app.js: transaction-safe batch reservation, participant-only approvals, completion guard, conditional obligation verification, and scoped obligation/batch visibility.
- server/sql/migrations/20261220_settlement_approval_safety.sql: adds the participant approval table.
- Registration fixes are retained in src/workspace.js, src/styles.css, index.source.html and server/src/routes/auth.routes.js.

Apply safely:
1. Stop the root server (Ctrl+C) and the server-folder process if it is running.
2. Back up the current project folder and export agrisettlex_db from phpMyAdmin.
3. Extract this ZIP into the project root, preserving the folder paths, and replace only the included files.
4. In phpMyAdmin, select agrisettlex_db, open SQL, and run the contents of server/sql/migrations/20261220_settlement_approval_safety.sql once.
5. Restart the root server with npm run dev.
6. Test using separate participant accounts. Each distinct debtor/creditor in a batch must approve; Admin/Financier can complete only after every required participant approval.

Important:
- Do not run this against a live/real-money settlement system. This project remains a prototype and does not transfer funds.
- The existing legacy SET-1 demo batch has no newly recorded participant approvals; it must not be completed through the new workflow.
- The repository's current test suite uses DB_MODE=memory. The new atomic workflow requires persistent MariaDB, so the old memory-backed settlement test is not a valid verification of the transaction path. Syntax checks passed; full MariaDB integration testing remains required.
