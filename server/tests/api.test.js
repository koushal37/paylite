// API tests: run the real Express app against a real PostgreSQL TEST database.
// Run with: npm test   (needs TEST_DATABASE_URL in .env; ALL data in that DB is deleted)
require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert/strict');

const TEST_DB = process.env.TEST_DATABASE_URL;

if (!TEST_DB) {
  test('API tests', { skip: 'Set TEST_DATABASE_URL in .env to run the tests' }, () => {});
} else {
  // Must be set BEFORE the app (and its db pool) is loaded.
  process.env.DATABASE_URL = TEST_DB;
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

  const app = require('../app');
  const { pool } = require('../config/db');
  const initDb = require('../scripts/initDb');
  let server;
  let base;

  // Small helper to call the API.
  async function api(method, path, { body, token, key } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (key) headers['Idempotency-Key'] = key;
    const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  }

  const signup = async (name) => {
    const r = await api('POST', '/api/auth/register', {
      body: { name, email: `${name.toLowerCase()}@test.com`, password: 'password123' },
    });
    return r.body.token;
  };
  const balance = async (token) => (await api('GET', '/api/wallet', { token })).body.balancePaise;

  test.before(async () => {
    await initDb();
    server = app.listen(0);
    base = `http://localhost:${server.address().port}`;
  });
  test.beforeEach(() => pool.query('TRUNCATE ledger_entries, transactions, wallets, users RESTART IDENTITY CASCADE'));
  test.after(async () => {
    server.close();
    await pool.end();
  });

  test('register returns a token, and a new wallet starts at zero', async () => {
    const token = await signup('Alice');
    assert.ok(token);
    assert.equal(await balance(token), 0);
  });

  test('duplicate email is rejected with 409', async () => {
    await signup('Alice');
    const r = await api('POST', '/api/auth/register', {
      body: { name: 'A2', email: 'ALICE@test.com', password: 'password123' },
    });
    assert.equal(r.status, 409);
  });

  test('login works with the right password and fails with the wrong one', async () => {
    await signup('Alice');
    const ok = await api('POST', '/api/auth/login', { body: { email: 'alice@test.com', password: 'password123' } });
    assert.equal(ok.status, 200);
    const me = await api('GET', '/api/auth/me', { token: ok.body.token });
    assert.equal(me.body.user.email, 'alice@test.com');
    const bad = await api('POST', '/api/auth/login', { body: { email: 'alice@test.com', password: 'wrong-pass' } });
    assert.equal(bad.status, 401);
  });

  test('protected routes reject missing and tampered tokens', async () => {
    const token = await signup('Alice');
    assert.equal((await api('GET', '/api/wallet')).status, 401);
    const [h, , s] = token.split('.');
    const fakePayload = Buffer.from(JSON.stringify({ userId: 2 })).toString('base64url');
    assert.equal((await api('GET', '/api/wallet', { token: `${h}.${fakePayload}.${s}` })).status, 401);
  });

  test('top-up adds money; transfer moves it from sender to receiver', async () => {
    const alice = await signup('Alice');
    const bob = await signup('Bob');
    assert.equal((await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: 50_000 } })).status, 201);
    const r = await api('POST', '/api/transfers', {
      token: alice, key: 'k1', body: { toEmail: 'bob@test.com', amountPaise: 20_000 },
    });
    assert.equal(r.status, 201);
    assert.equal(await balance(alice), 30_000);
    assert.equal(await balance(bob), 20_000);
  });

  test('insufficient funds: 422 and NO balance changes (atomicity)', async () => {
    const alice = await signup('Alice');
    const bob = await signup('Bob');
    await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: 1_000 } });
    const r = await api('POST', '/api/transfers', {
      token: alice, key: 'k1', body: { toEmail: 'bob@test.com', amountPaise: 5_000 },
    });
    assert.equal(r.status, 422);
    assert.equal(r.body.error.code, 'INSUFFICIENT_FUNDS');
    assert.equal(await balance(alice), 1_000);
    assert.equal(await balance(bob), 0);
  });

  test('retrying with the same Idempotency-Key does not charge twice', async () => {
    const alice = await signup('Alice');
    const bob = await signup('Bob');
    await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: 10_000 } });
    const req = { token: alice, key: 'retry-key', body: { toEmail: 'bob@test.com', amountPaise: 3_000 } };
    const first = await api('POST', '/api/transfers', req);
    const second = await api('POST', '/api/transfers', req);
    assert.equal(second.status, 200);
    assert.equal(second.body.replayed, true);
    assert.equal(second.body.id, first.body.id);
    assert.equal(await balance(alice), 7_000);
    assert.equal(await balance(bob), 3_000);
  });

  test('reusing an Idempotency-Key for a different amount returns 409', async () => {
    const alice = await signup('Alice');
    await signup('Bob');
    await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: 10_000 } });
    await api('POST', '/api/transfers', { token: alice, key: 'k', body: { toEmail: 'bob@test.com', amountPaise: 3_000 } });
    const r = await api('POST', '/api/transfers', { token: alice, key: 'k', body: { toEmail: 'bob@test.com', amountPaise: 4_000 } });
    assert.equal(r.status, 409);
  });

  test('invalid requests are rejected with clear errors', async () => {
    const alice = await signup('Alice');
    await signup('Bob');
    const send = (body, key = 'k') => api('POST', '/api/transfers', { token: alice, key, body });
    assert.equal((await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: -5 } })).status, 400);
    assert.equal((await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: 10.5 } })).status, 400);
    assert.equal((await send({ toEmail: 'alice@test.com', amountPaise: 100 })).status, 400); // to yourself
    assert.equal((await send({ toEmail: 'nobody@test.com', amountPaise: 100 })).status, 404);
    assert.equal((await send({ toEmail: 'bob@test.com', amountPaise: 100 }, null)).status, 400); // no key
  });

  test('concurrent transfers can never overspend (race condition)', async () => {
    const alice = await signup('Alice');
    const bob = await signup('Bob');
    await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: 1_000 } });
    // 5 transfers of ₹3 fired at the SAME time, but there is only ₹10: exactly 3 may succeed.
    const results = await Promise.all([1, 2, 3, 4, 5].map((i) => api('POST', '/api/transfers', {
      token: alice, key: `c${i}`, body: { toEmail: 'bob@test.com', amountPaise: 300 },
    })));
    assert.equal(results.filter((r) => r.status === 201).length, 3);
    assert.equal(results.filter((r) => r.status === 422).length, 2);
    assert.equal(await balance(alice), 100);
    assert.equal(await balance(bob), 900);
  });

  test('ledger always reconciles with stored balances', async () => {
    const alice = await signup('Alice');
    const bob = await signup('Bob');
    await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: 10_000 } });
    await api('POST', '/api/transfers', { token: alice, key: 'a', body: { toEmail: 'bob@test.com', amountPaise: 2_500 } });
    await api('POST', '/api/transfers', { token: bob, key: 'b', body: { toEmail: 'alice@test.com', amountPaise: 1_000 } });
    const { rows } = await pool.query(`
      SELECT w.id, w.balance_paise, COALESCE(SUM(le.amount_paise), 0) AS ledger_total
      FROM wallets w LEFT JOIN ledger_entries le ON le.wallet_id = w.id
      GROUP BY w.id`);
    for (const row of rows) assert.equal(Number(row.balance_paise), Number(row.ledger_total));
  });

  test('history is newest-first and paginates with a cursor', async () => {
    const alice = await signup('Alice');
    await signup('Bob');
    await api('POST', '/api/wallet/topup', { token: alice, body: { amountPaise: 10_000 } });
    for (let i = 1; i <= 3; i += 1) {
      await api('POST', '/api/transfers', { token: alice, key: `k${i}`, body: { toEmail: 'bob@test.com', amountPaise: 100 * i } });
    }
    const page1 = (await api('GET', '/api/transactions?limit=2', { token: alice })).body;
    assert.equal(page1.items.length, 2);
    assert.equal(page1.items[0].amountPaise, 300);
    assert.equal(page1.items[0].direction, 'DEBIT');
    assert.equal(page1.items[0].counterparty, 'bob@test.com');
    const page2 = (await api('GET', `/api/transactions?limit=2&before=${page1.nextBefore}`, { token: alice })).body;
    assert.equal(page2.items.length, 2);
    assert.equal(page2.items[1].type, 'TOPUP');
  });
}
