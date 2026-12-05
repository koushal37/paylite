const { ValidationError } = require('./AppError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_AMOUNT_PAISE = 10_000_000; // ₹1,00,000 per transaction (business rule)

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

function validateAmount(amountPaise) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new ValidationError('amountPaise must be a positive whole number (1 rupee = 100 paise)');
  }
  if (amountPaise > MAX_AMOUNT_PAISE) {
    throw new ValidationError(`amountPaise cannot exceed ${MAX_AMOUNT_PAISE}`);
  }
}

module.exports = { EMAIL_REGEX, MAX_AMOUNT_PAISE, normalizeEmail, validateAmount };
