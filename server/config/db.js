// PostgreSQL connection pool + transaction helper.
require('dotenv').config();
const { Pool } = require('pg');

// A pool keeps a few open connections and reuses them,
// instead of opening a new connection for every query (slow).
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

// Run fn(client) inside a database transaction.
// Either EVERYTHING inside is saved (COMMIT) or, if anything throws, NOTHING is (ROLLBACK).
// All queries must use the same `client`, because a transaction belongs to one connection.
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release(); // give the connection back to the pool
  }
}

module.exports = { pool, withTransaction };
