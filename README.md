# PayLite: Digital Wallet & Payments App

A full-stack digital wallet: users sign up, add money, send money to each other by email, and see their transaction history. The backend is built to handle what matters in payments:

- money is never created or lost
- a retried request never charges twice
- two requests at the same time can't spend the same money

**Tech stack:** React (Vite) · Node.js · Express.js · PostgreSQL · JWT · bcrypt

## Features

- **Auth:** register and log in, bcrypt-hashed passwords, JWT bearer tokens, protected routes
- **Wallets:** amounts are stored as integer **paise** (`BIGINT`), never floats, to avoid rounding errors
- **Atomic transfers:** a PostgreSQL transaction makes both wallets update or neither (`BEGIN … COMMIT / ROLLBACK`)
- **Idempotency keys:** a retried or double-clicked payment with the same `Idempotency-Key` returns the original result instead of charging twice
- **Concurrency-safe:** `SELECT … FOR UPDATE` row locks prevent double-spending, and wallets are locked in a fixed order to avoid deadlocks
- **Double-entry ledger:** every transfer writes a debit and a credit entry, and a wallet's balance always equals the sum of its entries
- **History:** newest first, with cursor-based pagination and "Load more" in the UI
- **12 automated API tests** against a real PostgreSQL database, including a concurrent-transfer race test

## Folder structure

```
paylite/
├── client/                  React frontend (Vite)
│   ├── src/
│   │   ├── pages/           AuthPage, Dashboard
│   │   ├── components/      TopUpForm, TransferForm, TransactionList
│   │   ├── api.js           fetch wrapper + money helpers
│   │   └── App.jsx
│   └── vite.config.js       proxies /api -> backend
└── server/                  Express backend
    ├── config/db.js         PostgreSQL pool + transaction helper
    ├── db/schema.sql        tables, constraints, indexes
    ├── models/              User, Wallet, Transaction (all SQL lives here)
    ├── services/            paymentService (top-up / transfer logic)
    ├── controllers/         request -> service -> response
    ├── routes/              URL -> controller
    ├── middleware/          auth (JWT), error handling
    ├── utils/               error classes, validators
    ├── scripts/initDb.js    creates the tables
    ├── tests/               API tests
    ├── app.js               Express app
    └── server.js            entry point
```

Request flow: **route → middleware → controller → service → model → PostgreSQL**

## Getting started

**Needs:** Node.js 18+, PostgreSQL (local, or a free cloud database such as Neon or Supabase)

```bash
# 1. Backend
cd server
npm install
cp .env.example .env          # then edit DATABASE_URL and JWT_SECRET
npm run db:init               # creates the tables
npm run dev                   # http://localhost:5000 (nodemon)

# 2. Frontend (new terminal)
cd client
npm install
npm run dev                   # http://localhost:5173
```

To create the databases locally, run `psql -U postgres` and then `CREATE DATABASE paylite;` and `CREATE DATABASE paylite_test;`.

**Run the tests:** set `TEST_DATABASE_URL` in `server/.env` (a separate database: tests delete its data), then run `npm test` inside `server/`.

## API

| Method | Endpoint | Auth | Body / headers |
|---|---|---|---|
| POST | `/api/auth/register` | – | `{ name, email, password }` |
| POST | `/api/auth/login` | – | `{ email, password }` → `{ user, token }` |
| GET | `/api/auth/me` | Bearer | – |
| GET | `/api/wallet` | Bearer | – |
| POST | `/api/wallet/topup` | Bearer | `{ amountPaise }`, optional `Idempotency-Key` |
| POST | `/api/transfers` | Bearer | `{ toEmail, amountPaise }`, **required** `Idempotency-Key` |
| GET | `/api/transactions?limit=20&before=<cursor>` | Bearer | – |

Errors always look like `{ "error": { "code": "INSUFFICIENT_FUNDS", "message": "Insufficient balance" } }`.

## Database design

```
users ──1:1── wallets ──1:N── ledger_entries ──N:1── transactions
```

- `wallets.balance_paise BIGINT CHECK (>= 0)`: the database itself refuses negative balances
- `transactions UNIQUE (user_id, idempotency_key)`: the database blocks duplicate payments
- Index on `ledger_entries (wallet_id, id DESC)`: fast history queries
