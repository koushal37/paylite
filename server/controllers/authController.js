const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { withTransaction } = require('../config/db');
const User = require('../models/User');
const Wallet = require('../models/Wallet');
const asyncHandler = require('../utils/asyncHandler');
const { EMAIL_REGEX, normalizeEmail } = require('../utils/validators');
const { ValidationError, ConflictError, AuthError, NotFoundError } = require('../utils/AppError');

const createToken = (userId) =>
  jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '1h' });

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const { name, password } = req.body || {};
  const email = normalizeEmail(req.body?.email);

  if (!name || !String(name).trim()) throw new ValidationError('name is required');
  if (!EMAIL_REGEX.test(email)) throw new ValidationError('a valid email is required');
  if (typeof password !== 'string' || password.length < 8) {
    throw new ValidationError('password must be at least 8 characters');
  }

  // Never store plain passwords. bcrypt adds a random salt and is slow on purpose.
  const passwordHash = await bcrypt.hash(password, 10);

  let user;
  try {
    // User + wallet are created together, or not at all.
    user = await withTransaction(async (client) => {
      const created = await User.create({ name: String(name).trim(), email, passwordHash }, client);
      await Wallet.create(created.id, client);
      return created;
    });
  } catch (err) {
    if (err.code === '23505') throw new ConflictError('email already registered');
    throw err;
  }

  res.status(201).json({ user, token: createToken(user.id) });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { password } = req.body || {};
  const email = normalizeEmail(req.body?.email);
  if (!email || !password) throw new ValidationError('email and password are required');

  const user = await User.findByEmailWithPassword(email);
  // Same message for "no such user" and "wrong password", so attackers can't
  // use this endpoint to discover which emails are registered.
  if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
    throw new AuthError('invalid email or password');
  }

  const { passwordHash, ...safeUser } = user;
  res.json({ user: safeUser, token: createToken(user.id) });
});

// GET /api/auth/me
const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new NotFoundError('user not found');
  res.json({ user });
});

module.exports = { register, login, getMe };
