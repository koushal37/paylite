// User model: all SQL for the users table lives here.
// Every method takes an optional `db` so it can run inside a transaction
// (pass the transaction client) or on its own (defaults to the pool).
const { pool } = require('../config/db');

class User {
  static format(row) {
    return row && { id: Number(row.id), name: row.name, email: row.email, createdAt: row.created_at };
  }

  static async create({ name, email, passwordHash }, db = pool) {
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`,
      [name, email, passwordHash],
    );
    return User.format(rows[0]);
  }

  // Includes password_hash: only used by login.
  static async findByEmailWithPassword(email, db = pool) {
    const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    return rows[0] ? { ...User.format(rows[0]), passwordHash: rows[0].password_hash } : null;
  }

  static async findById(id, db = pool) {
    const { rows } = await db.query('SELECT id, name, email, created_at FROM users WHERE id = $1', [id]);
    return User.format(rows[0]) || null;
  }
}

module.exports = User;
