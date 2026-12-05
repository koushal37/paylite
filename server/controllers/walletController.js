const paymentService = require('../services/paymentService');
const asyncHandler = require('../utils/asyncHandler');

// GET /api/wallet
const getWallet = asyncHandler(async (req, res) => {
  res.json(await paymentService.getBalance(req.userId));
});

// POST /api/wallet/topup   body: { amountPaise }   header (optional): Idempotency-Key
const topUp = asyncHandler(async (req, res) => {
  const tx = await paymentService.topUp(req.userId, req.body?.amountPaise, req.get('Idempotency-Key'));
  res.status(tx.replayed ? 200 : 201).json(tx);
});

module.exports = { getWallet, topUp };
