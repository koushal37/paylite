// Protects routes: requires "Authorization: Bearer <token>" and sets req.userId.
const jwt = require('jsonwebtoken');
const { AuthError } = require('../utils/AppError');

function protect(req, res, next) {
  const [scheme, token] = (req.get('Authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) return next(new AuthError('Missing Bearer token'));

  try {
    // verify() checks the signature AND the expiry. If anyone edited the token, this throws.
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.userId;
    next();
  } catch {
    next(new AuthError('Invalid or expired token'));
  }
}

module.exports = { protect };
