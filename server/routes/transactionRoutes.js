const express = require('express');
const { createTransfer, getTransactions } = require('../controllers/transactionController');
const { protect } = require('../middleware/authMiddleware');

// Two small routers: /api/transfers (send money) and /api/transactions (history)
const transferRouter = express.Router();
transferRouter.post('/', protect, createTransfer);

const transactionRouter = express.Router();
transactionRouter.get('/', protect, getTransactions);

module.exports = { transferRouter, transactionRouter };
