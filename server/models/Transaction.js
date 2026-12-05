// Transaction model: transactions + ledger_entries tables.
const { pool } = require('../config/db');

class Transaction {
  static format(row) {
    return row && {
      id: Number(row.id),
      type: row.type,
      fromWalletId: row.from_wallet_id == null ? null : Number(row.from_wallet_id),
      toWalletId: Number(row.to_wallet_id),
      amountPaise: Number(row.amount_paise),
      createdAt: row.created_at,
    };
  }

  static async create({ type, userId, fromWalletId = null, toWalletId, amountPaise, idempotencyKey = null }, db = pool) {
    const { rows } = await db.query(
      `INSERT INTO transactions (type, user_id, from_wallet_id, to_wallet_id, amount_paise, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [type, userId, fromWalletId, toWalletId, amountPaise, idempotencyKey],
    );
    return Transaction.format(rows[0]);
  }

  static async findByIdempotencyKey(userId, key, db = pool) {
    const { rows } = await db.query(
      'SELECT * FROM transactions WHERE user_id = $1 AND idempotency_key = $2',
      [userId, key],
    );
    return Transaction.format(rows[0]) || null;
  }

  static async addLedgerEntry(transactionId, walletId, amountPaise, db = pool) {
    await db.query(
      'INSERT INTO ledger_entries (transaction_id, wallet_id, amount_paise) VALUES ($1, $2, $3)',
      [transactionId, walletId, amountPaise],
    );
  }

  // Newest first. Cursor pagination: pass the last entry id you saw as `before`.
  // The CASE picks the OTHER wallet in the transaction so we can show who it was with.
  static async historyForWallet(walletId, { limit, before }, db = pool) {
    const { rows } = await db.query(
      `SELECT le.id AS entry_id, t.id AS transaction_id, t.type, le.amount_paise, t.created_at,
              cu.email AS counterparty
       FROM ledger_entries le
       JOIN transactions t ON t.id = le.transaction_id
       LEFT JOIN wallets cw
              ON cw.id = CASE WHEN le.amount_paise < 0 THEN t.to_wallet_id ELSE t.from_wallet_id END
       LEFT JOIN users cu ON cu.id = cw.user_id
       WHERE le.wallet_id = $1 AND ($2::int IS NULL OR le.id < $2)
       ORDER BY le.id DESC
       LIMIT $3`,
      [walletId, before, limit],
    );
    return rows.map((r) => ({
      entryId: Number(r.entry_id),
      transactionId: Number(r.transaction_id),
      type: r.type,
      direction: Number(r.amount_paise) < 0 ? 'DEBIT' : 'CREDIT',
      amountPaise: Math.abs(Number(r.amount_paise)),
      counterparty: r.counterparty || null, // null for top-ups
      createdAt: r.created_at,
    }));
  }

  static async ledgerTotal(walletId, db = pool) {
    const { rows } = await db.query(
      'SELECT COALESCE(SUM(amount_paise), 0) AS total FROM ledger_entries WHERE wallet_id = $1',
      [walletId],
    );
    return Number(rows[0].total);
  }
}

module.exports = Transaction;
