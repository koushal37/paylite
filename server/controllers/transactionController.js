const paymentService = require('../services/paymentService');
const asyncHandler = require('../utils/asyncHandler');

// POST /api/transfers   body: { toEmail, amountPaise }   header (required): Idempotency-Key
const createTransfer = asyncHandler(async (req, res) => {
  const { toEmail, amountPaise } = req.body || {};
  const tx = await paymentService.transfer(req.userId, toEmail, amountPaise, req.get('Idempotency-Key'));
  res.status(tx.replayed ? 200 : 201).json(tx); // 200 = this was a replay of an earlier request
});

// GET /api/transactions?limit=20&before=<cursor>
const getTransactions = asyncHandler(async (req, res) => {
  res.json(await paymentService.getHistory(req.userId, req.query));
});

module.exports = { createTransfer, getTransactions };
