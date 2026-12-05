// Wallet model: all SQL for the wallets table.
const { pool } = require('../config/db');

class Wallet {
  // pg returns BIGINT as a string (JS numbers can't hold every 64-bit value),
  // so we convert. Our amounts are far below Number.MAX_SAFE_INTEGER.
  static format(row) {
    return row && { id: Number(row.id), userId: Number(row.user_id), balancePaise: Number(row.balance_paise) };
  }

  static async create(userId, db = pool) {
    const { rows } = await db.query('INSERT INTO wallets (user_id) VALUES ($1) RETURNING *', [userId]);
    return Wallet.format(rows[0]);
  }

  static async findByUserId(userId, db = pool) {
    const { rows } = await db.query('SELECT * FROM wallets WHERE user_id = $1', [userId]);
    return Wallet.format(rows[0]) || null;
  }

  static async findByUserEmail(email, db = pool) {
    const { rows } = await db.query(
      `SELECT w.* FROM wallets w JOIN users u ON u.id = w.user_id WHERE u.email = $1`,
      [email],
    );
    return Wallet.format(rows[0]) || null;
  }

  // Locks the given wallet rows until the transaction ends (SELECT ... FOR UPDATE).
  // Other transactions that want these rows must WAIT, which prevents double-spending.
  // ORDER BY id: always lock in the same order, so two opposite transfers
  // (A->B and B->A at the same time) can't DEADLOCK waiting on each other.
  static async lockMany(ids, db) {
    const { rows } = await db.query(
      'SELECT * FROM wallets WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE',
      [ids],
    );
    return rows.map(Wallet.format);
  }

  static async changeBalance(walletId, deltaPaise, db) {
    const { rows } = await db.query(
      `UPDATE wallets SET balance_paise = balance_paise + $1, updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [deltaPaise, walletId],
    );
    return Wallet.format(rows[0]);
  }
}

module.exports = Wallet;
