const express = require('express');
const { getWallet, topUp } = require('../controllers/walletController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect); // every wallet route needs login

router.get('/', getWallet);
router.post('/topup', topUp);

module.exports = router;
