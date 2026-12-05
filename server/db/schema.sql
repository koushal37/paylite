-- PayLite database schema (PostgreSQL)
-- All money is stored as BIGINT paise (1 rupee = 100 paise), never as floats.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- One wallet per user (UNIQUE user_id = one-to-one relationship).
-- CHECK: the database itself refuses a negative balance (last line of defence).
CREATE TABLE IF NOT EXISTS wallets (
  id            SERIAL PRIMARY KEY,
  user_id       INT         NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  balance_paise BIGINT      NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One row per money movement.
-- UNIQUE (user_id, idempotency_key): a user can't reuse a key, which is what
-- stops a retried request from charging twice.
CREATE TABLE IF NOT EXISTS transactions (
  id              SERIAL PRIMARY KEY,
  type            VARCHAR(10)  NOT NULL CHECK (type IN ('TOPUP', 'TRANSFER')),
  user_id         INT          NOT NULL REFERENCES users(id),
  from_wallet_id  INT          REFERENCES wallets(id),
  to_wallet_id    INT          NOT NULL REFERENCES wallets(id),
  amount_paise    BIGINT       NOT NULL CHECK (amount_paise > 0),
  idempotency_key VARCHAR(100),
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, idempotency_key)
);

-- Ledger: negative amount = debit, positive = credit.
-- A transfer writes two entries that sum to zero (double-entry style),
-- so every wallet's balance must equal the SUM of its entries.
CREATE TABLE IF NOT EXISTS ledger_entries (
  id             SERIAL PRIMARY KEY,
  transaction_id INT    NOT NULL REFERENCES transactions(id),
  wallet_id      INT    NOT NULL REFERENCES wallets(id),
  amount_paise   BIGINT NOT NULL
);

-- Makes "show my history" fast: no full-table scan.
CREATE INDEX IF NOT EXISTS idx_ledger_wallet_id ON ledger_entries (wallet_id, id DESC);
