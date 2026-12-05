// Creates all tables. Run once with: npm run db:init
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');

async function initDb() {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Database tables are ready.');
}

if (require.main === module) {
  initDb()
    .catch((err) => {
      console.error('Failed to set up database:', err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = initDb;
