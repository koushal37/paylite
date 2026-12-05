// Payment business logic: top-ups, transfers, history.
// Controllers handle HTTP; this file handles MONEY. Read it carefully before interviews.

const { withTransaction } = require('../config/db');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const { validateAmount, normalizeEmail } = require('../utils/validators');
const {
  ValidationError, NotFoundError, ConflictError, InsufficientFundsError,
} = require('../utils/AppError');

const PG_UNIQUE_VIOLATION = '23505';

async function getWalletOrFail(userId) {
  const wallet = await Wallet.findByUserId(userId);
  if (!wallet) throw new NotFoundError('wallet not found');
  return wallet;
}

// Idempotency: if this user already used this key, return the ORIGINAL result
// instead of moving money again. Same key + different request = 409 Conflict.
async function findReplay(userId, key, expected) {
  if (!key) return null;
  const existing = await Transaction.findByIdempotencyKey(userId, key);
  if (!existing) return null;
  const same = existing.type === expected.type
    && existing.amountPaise === expected.amountPaise
    && existing.toWalletId === expected.toWalletId;
  if (!same) throw new ConflictError('Idempotency-Key was already used for a different request');
  return { ...existing, replayed: true };
}

// Runs a money-moving function. If two requests with the same key arrive at the
// SAME moment, both pass the first replay check, but the UNIQUE constraint lets
// only one INSERT succeed. The other gets error 23505, rolls back, and we replay.
async function runIdempotent(userId, key, expected, work) {
  const replay = await findReplay(userId, key, expected);
  if (replay) return replay;
  try {
    return await withTransaction(work);
  } catch (err) {
    if (err.code === PG_UNIQUE_VIOLATION && key) {
      const again = await findReplay(userId, key, expected);
      if (again) return again;
    }
    throw err;
  }
}

async function getBalance(userId) {
  const wallet = await getWalletOrFail(userId);
  return { walletId: wallet.id, balancePaise: wallet.balancePaise };
}

// Add money to your own wallet (simulates loading money from a bank/card).
async function topUp(userId, amountPaise, idempotencyKey = null) {
  validateAmount(amountPaise);
  const wallet = await getWalletOrFail(userId);
  const expected = { type: 'TOPUP', amountPaise, toWalletId: wallet.id };

  return runIdempotent(userId, idempotencyKey, expected, async (client) => {
    const tx = await Transaction.create(
      { type: 'TOPUP', userId, toWalletId: wallet.id, amountPaise, idempotencyKey }, client,
    );
    await Transaction.addLedgerEntry(tx.id, wallet.id, amountPaise, client);
    await Wallet.changeBalance(wallet.id, amountPaise, client);
    return { ...tx, replayed: false };
  });
}

// Send money to another user by email.
async function transfer(userId, toEmail, amountPaise, idempotencyKey) {
  validateAmount(amountPaise);
  if (!idempotencyKey) throw new ValidationError('Idempotency-Key header is required for transfers');
  if (!toEmail) throw new ValidationError('toEmail is required');

  const from = await getWalletOrFail(userId);
  const to = await Wallet.findByUserEmail(normalizeEmail(toEmail));
  if (!to) throw new NotFoundError('recipient not found');
  if (to.id === from.id) throw new ValidationError('cannot transfer to yourself');
  const expected = { type: 'TRANSFER', amountPaise, toWalletId: to.id };

  return runIdempotent(userId, idempotencyKey, expected, async (client) => {
    // 1. Lock both wallets (in id order, to avoid deadlock) and read FRESH balances.
    const locked = await Wallet.lockMany([from.id, to.id], client);
    const sender = locked.find((w) => w.id === from.id);

    // 2. Safe to check now: nobody else can change this balance until we COMMIT.
    if (sender.balancePaise < amountPaise) throw new InsufficientFundsError(); // -> ROLLBACK

    // 3. Record the transaction, move the money, write both ledger entries.
    const tx = await Transaction.create(
      { type: 'TRANSFER', userId, fromWalletId: from.id, toWalletId: to.id, amountPaise, idempotencyKey },
      client,
    );
    await Wallet.changeBalance(from.id, -amountPaise, client);
    await Wallet.changeBalance(to.id, amountPaise, client);
    await Transaction.addLedgerEntry(tx.id, from.id, -amountPaise, client); // debit
    await Transaction.addLedgerEntry(tx.id, to.id, amountPaise, client); // credit
    return { ...tx, replayed: false };
  });
}

async function getHistory(userId, { limit, before } = {}) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const cursor = before ? parseInt(before, 10) || null : null;
  const wallet = await getWalletOrFail(userId);
  const items = await Transaction.historyForWallet(wallet.id, { limit: safeLimit, before: cursor });
  return {
    items: items.map(({ entryId, ...rest }) => rest),
    nextBefore: items.length === safeLimit ? items[items.length - 1].entryId : null,
  };
}

// Audit: the stored balance must equal the sum of the wallet's ledger entries.
async function reconcile(userId) {
  const wallet = await getWalletOrFail(userId);
  const ledgerTotalPaise = await Transaction.ledgerTotal(wallet.id);
  return { balancePaise: wallet.balancePaise, ledgerTotalPaise, ok: wallet.balancePaise === ledgerTotalPaise };
}

module.exports = { getBalance, topUp, transfer, getHistory, reconcile };
