# Core Banking Engine

A high-performance Node.js / Express Core Banking API built to handle extreme transactional concurrency, prevent double-spending, and maintain absolute ACID compliance under heavy load.

## 🚀 Key Features & Performance Metrics

This engine was specifically designed and stress-tested to resolve the most difficult challenges in fintech: **Race conditions, Deadlocks, and Double-Spending**.

### 1. High-Concurrency Transaction Resolution
Implemented **Optimistic Concurrency Control (OCC)** using versioning and a custom Exponential Backoff with Jitter algorithm to queue and resolve extreme transaction contention.
* **Performance:** Successfully resolved **100 concurrent transfer requests** hitting the exact same database row at the exact same millisecond with a **100% success rate** (0 dropped transactions).
* **Stress Test:** Handled 300 simultaneous requests on a single row with a 90%+ success rate (271 processed, 29 cleanly dropped to protect data integrity).

### 2. The "Double-Spend" (Overdraft) Protection
Financial systems must prevent users from spending money they don't have, especially if they send multiple requests at the exact same time.
* **Performance:** Subjected to 5 simultaneous requests attempting to transfer $100 out of an account containing exactly $100. The system perfectly processed 1 transaction and blocked the other 4, preventing negative balances.

### 3. Circular Deadlock Prevention
Tested against circular race conditions where Account A transfers to Account B, at the exact same millisecond Account B transfers to Account A.
* **Performance:** Handled 20 simultaneous circular transactions. The OCC system accurately dropped conflicting locks without crashing the database, resulting in a perfect $0 discrepancy in expected balances.

### 4. Mathematical Ledger Integrity
Statement generation dynamically works backward from the current balance, calculating the net-change of every transaction in history to deduce the absolute opening balance.
* **Performance:** Verified across 750+ heavily-contested concurrent transactions. The calculated running ledger matched the database's hard state down to the 4th decimal place.

## 🛠️ Technology Stack
* **Backend:** Node.js, Express.js
* **Database:** PostgreSQL
* **ORM:** Prisma
* **Testing:** Custom concurrency stress-testing scripts (Promise.all payloads)
* **Architecture:** MVC, RESTful API, Optimistic Locking

## 📂 Project Structure
* `/src/controllers` - Transaction and Account logic, including the Exponential Backoff wrapper.
* `/src/routes` - Express routing.
* `/prisma/schema.prisma` - PostgreSQL schema utilizing `version` integers for OCC.
* `/test-*.js` - Standalone stress-testing scripts simulating Overdrafts, Idempotency, Deadlocks, and Statement Integrity.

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
