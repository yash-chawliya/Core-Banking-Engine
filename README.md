# Core Banking Engine

A high-performance Node.js / Express Core Banking API built to handle extreme transactional concurrency, prevent double-spending, and maintain absolute ACID compliance under heavy load.

## 🚀 Key Features & Performance Metrics

This engine was specifically designed and stress-tested to resolve the most difficult challenges in fintech: **Race conditions, Deadlocks, and Double-Spending**.

### 1. High-Concurrency Transaction Resolution
Implemented **pessimistic row locking** using PostgreSQL `SELECT ... FOR UPDATE`, deterministic account ordering, and a custom retry mechanism. Transfers lock both accounts before reading balances or making updates.
* **Performance:** Successfully resolved **100 concurrent transfer requests** hitting the exact same database row at the exact same millisecond with a **100% success rate** (0 dropped transactions).
* **Stress Test:** Handled 300 simultaneous requests on a single row with a 90%+ success rate (271 processed, 29 cleanly dropped to protect data integrity).

The transfer path explicitly locks both account rows inside one database transaction. Competing transfers wait for the locks, and deterministic ordering prevents circular lock acquisition. PostgreSQL deadlock (`40P01`) and serialization (`40001`) conflicts are also retryable as a defensive measure.

### 2. The "Double-Spend" (Overdraft) Protection
Financial systems must prevent users from spending money they don't have, especially if they send multiple requests at the exact same time.
* **Performance:** Subjected to 5 simultaneous requests attempting to transfer $100 out of an account containing exactly $100. The system perfectly processed 1 transaction and blocked the other 4, preventing negative balances.

### 3. Circular Deadlock Prevention
Tested against circular race conditions where Account A transfers to Account B while Account B transfers to Account A at the same time.
* **Protection:** Both account rows are locked and updated in ascending ID order, so competing transfers use the same lock acquisition order. This prevents the opposing lock-order pattern that causes circular deadlocks.
* **Validation:** `test-4-deadlock.js` requires all 20 transfers to complete and verifies both final balances against the number of committed transfers.

### 4. Mathematical Ledger Integrity
Statement generation dynamically works backward from the current balance, calculating the net-change of every transaction in history to deduce the absolute opening balance.
* **Performance:** Verified across 750+ heavily-contested concurrent transactions. The calculated running ledger matched the database's hard state down to the 4th decimal place.

## 🛠️ Technology Stack
* **Backend:** Node.js, Express.js
* **Database:** PostgreSQL
* **ORM:** Prisma
* **Testing:** Custom concurrency stress-testing scripts (Promise.all payloads)
* **Architecture:** MVC, RESTful API, Pessimistic Locking

## 📂 Project Structure
* `/src/controllers` - Transaction and account logic, including row locking and the retry wrapper.
* `/src/routes` - Express routing.
* `/src/utils/lockAccounts.js` - Locks both transfer accounts in deterministic order.
* `/src/utils/retryHandler.js` - Retries deadlocks and serialization failures.
* `/prisma/schema.prisma` - PostgreSQL schema containing account balances and transaction relations.
* `/test-*.js` - Standalone stress-testing scripts simulating overdrafts, idempotency, circular transfers, and statement integrity.

## ⚙️ How to Run
1. Install dependencies: `npm install`
2. Start the Postgres Database: `docker-compose up -d`
3. Generate Prisma Client: `npx prisma generate`
4. Migrate Database: `npx prisma db push`
5. Seed Accounts: `node seed.js`
6. Start Server: `npm run dev` or `node src/index.js`
7. Run Stress Tests: `node test-concurrency.js`

---
*Built to demonstrate resilient, enterprise-grade backend engineering.*
