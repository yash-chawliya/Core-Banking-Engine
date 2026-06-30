const express = require('express');
const transactionController = require('../controllers/transaction.controller');

const router = express.Router();

router.post('/transfer', transactionController.transferFunds);

module.exports = router;
